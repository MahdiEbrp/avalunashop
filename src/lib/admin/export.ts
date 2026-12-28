import type { Prisma } from '@/generated/prisma/client'
import { recordAudit } from '@/lib/audit'
import { buildCsv, formatJalaliDate, normalizePersianText } from '@/lib/csv'
import type { Section } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import {
   ADMIN_WRITE_POLICY,
   clientIp,
   consumeAll,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import {
   type AdminActor,
   forbidden,
   requirePermission,
} from '@/lib/require-permission'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const CSV_CONST_FORMAT_SCHEMA_Z_E = 'csv' as const
const CSV_SEMICOLON = 'csv-semicolon' as const
const XLSX = 'xlsx' as const
const LIMIT_10 = 10
const HYPHEN_SEPARATOR = '-' as const
const READ = 'read' as const
const FORMAT = 'format' as const
const INVALID_EXPORT_FORMAT_2 = 'INVALID_EXPORT_FORMAT' as const
const LIMIT_5000 = 5000
const SEMICOLON_SEPARATOR = ';' as const
const COMMA_SEPARATOR = ',' as const
const UNKNOWN = 'unknown' as const
const EXPORT_2 = 'EXPORT' as const
const EXPORT_3 = 'Export' as const
const APPLICATION_VND_OPENXMLFORMATS_OFFICEDOCUMENT_SP =
   'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' as const
const TEXT_CSV_CHARSET_UTF_8 = 'text/csv; charset=utf-8' as const
const EXPORT_TRUNCATED_HEADER_VALUE = '1' as const
const EXPORT_FAILED_2 = 'EXPORT_FAILED' as const

export type ExportFormat = 'csv' | 'csv-semicolon' | 'xlsx'
export type ExportValue = string | number | boolean | Date | null | undefined

export interface ExportColumn<Row> {
   header: string
   value: (row: Row) => ExportValue
   kind?: 'text' | 'number' | 'date'
}

export interface ExportConfig<Query, Row> {
   section: Section
   rateKey: string
   filenameBase: string
   sheetName: string
   maxRows?: number
   sensitive?: boolean
   parse: (params: Record<string, string>) => Query
   /* The actor is passed so an export can apply the same per-role scope
      its list page applies; an unscoped export leaks the hidden rows. */
   count: (query: Query, actor: AdminActor) => Promise<number>
   fetch: (query: Query, take: number, actor: AdminActor) => Promise<Row[]>
   columns: readonly ExportColumn<Row>[]
}

const formatSchema = z.enum([CSV_CONST_FORMAT_SCHEMA_Z_E, CSV_SEMICOLON, XLSX])
const dayStamp = () =>
   new Date().toISOString().slice(0, LIMIT_10).replaceAll(HYPHEN_SEPARATOR, '')

// eslint-disable-next-line sonarjs/function-return-type -- spreadsheet cells intentionally preserve numeric and boolean types
function cellValue(value: ExportValue): string | number | boolean {
   if (value instanceof Date) return formatJalaliDate(value)
   if (typeof value === 'string') return normalizePersianText(value)
   return value ?? ''
}

async function xlsxBody<Query, Row>(
   config: ExportConfig<Query, Row>,
   rows: Row[]
): Promise<Uint8Array> {
   // Keep the ZIP/XML writer server-only and leave CSV requests lightweight.
   const { buildXlsx } = await import('@/lib/xlsx')
   return buildXlsx({
      sheetName: config.sheetName,
      columns: config.columns.map(({ header, kind }) => ({ header, kind })),
      rows: rows.map((row) =>
         config.columns.map((column) => cellValue(column.value(row)))
      ),
   })
}

/** Permission, quota, pagination ceiling, serialization and optional audit for exports. */
export function createExportRoute<Query, Row>(
   config: ExportConfig<Query, Row>
) {
   return async function GET(req: Request): Promise<Response> {
      const actor = await requirePermission(req, config.section, READ)
      if (!actor) return forbidden()

      const url = new URL(req.url)
      const format = formatSchema.safeParse(
         url.searchParams.get(FORMAT) ?? CSV_CONST_FORMAT_SCHEMA_Z_E
      )
      if (!format.success) {
         return NextResponse.json(
            { message: INVALID_EXPORT_FORMAT_2 },
            { status: 400 }
         )
      }
      const limit = await consumeAll([
         {
            key: limitKey(config.rateKey, clientIp(req), actor.id),
            policy: ADMIN_WRITE_POLICY,
         },
      ])
      if (!limit.allowed) return tooManyRequests(limit.retryAfterSeconds)

      const params = Object.fromEntries(url.searchParams.entries())
      try {
         const query = config.parse(params)
         const maxRows = Math.min(
            LIMIT_5000,
            Math.max(1, config.maxRows ?? LIMIT_5000)
         )
         const [total, rows] = await Promise.all([
            config.count(query, actor),
            config.fetch(query, maxRows, actor),
         ])
         const { data: selectedFormat } = format
         const isXlsx = selectedFormat === XLSX
         const delimiter =
            selectedFormat === CSV_SEMICOLON ? SEMICOLON_SEPARATOR : COMMA_SEPARATOR
         const body = isXlsx
            ? await xlsxBody(config, rows)
            : buildCsv({
                 headers: config.columns.map((column) => column.header),
                 rows: rows.map((row) =>
                    config.columns.map((column) => cellValue(column.value(row)))
                 ),
                 delimiter,
              })

         if (config.sensitive) {
            // A read export still needs a durable audit event before returning the file.
            await prisma.$transaction(async (tx: Prisma.TransactionClient) =>
               recordAudit(tx, {
                  actorId: actor.id,
                  actorRole: actor.roles[0] ?? UNKNOWN,
                  action: EXPORT_2,
                  entityType: EXPORT_3,
                  entityId: config.section,
                  metadata: {
                     section: config.section,
                     count: rows.length,
                     filters: params,
                  },
               })
            )
         }

         const extension = isXlsx ? XLSX : CSV_CONST_FORMAT_SCHEMA_Z_E
         const filename = `${config.filenameBase}-${dayStamp()}.${extension}`
         const responseBody = isXlsx
            ? new Blob([Uint8Array.from(body as Uint8Array)])
            : (body as string)
         const formatAttachmentFilenameFilenameFilenameUtf_8Enco = () => {
            const formatted =
               `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}` as const
            return formatted
         }
         return new Response(responseBody, {
            headers: {
               'Content-Type': isXlsx
                  ? APPLICATION_VND_OPENXMLFORMATS_OFFICEDOCUMENT_SP
                  : TEXT_CSV_CHARSET_UTF_8,
               'Content-Disposition':
                  formatAttachmentFilenameFilenameFilenameUtf_8Enco(),
               'X-Total-Count': String(total),
               'X-Exported-Count': String(rows.length),
               ...(total > rows.length
                  ? { 'X-Export-Truncated': EXPORT_TRUNCATED_HEADER_VALUE }
                  : {}),
               'Cache-Control': RESPONSE_CACHE_NO_STORE,
            },
         })
      } catch (error) {
         const formatConfigRateKeyFailed = `${config.rateKey} failed` as const
         console.error(formatConfigRateKeyFailed, error)
         return NextResponse.json({ message: EXPORT_FAILED_2 }, { status: 500 })
      }
   }
}
