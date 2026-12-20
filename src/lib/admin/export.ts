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
import { forbidden, requirePermission } from '@/lib/require-permission'
import { NextResponse } from 'next/server'
import { z } from 'zod'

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
   count: (query: Query) => Promise<number>
   fetch: (query: Query, take: number) => Promise<Row[]>
   columns: readonly ExportColumn<Row>[]
}

const formatSchema = z.enum(['csv', 'csv-semicolon', 'xlsx'])
const dayStamp = () => new Date().toISOString().slice(0, 10).replaceAll('-', '')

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
   // ExcelJS stays on the server; never send spreadsheet templates from the browser.
   const { default: ExcelJS } = await import('exceljs')
   const workbook = new ExcelJS.Workbook()
   const sheet = workbook.addWorksheet(config.sheetName, {
      views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }],
   })
   sheet.addRow(config.columns.map((column) => column.header))
   sheet.getRow(1).font = { bold: true }
   sheet.getRow(1).alignment = { horizontal: 'right' }
   for (const row of rows) {
      sheet.addRow(
         config.columns.map((column) => {
            const value = cellValue(column.value(row))
            // Formula objects are never constructed from user input.
            return value
         })
      )
   }
   for (const [index, column] of config.columns.entries()) {
      const width = Math.max(
         column.header.length,
         ...rows.map((row) => String(cellValue(column.value(row))).length)
      )
      sheet.getColumn(index + 1).width = Math.min(50, Math.max(12, width + 2))
      sheet.getColumn(index + 1).alignment = { horizontal: 'right' }
      if (column.kind === 'text') sheet.getColumn(index + 1).numFmt = '@'
   }
   return new Uint8Array(await workbook.xlsx.writeBuffer())
}

/** Permission, quota, pagination ceiling, serialization and optional audit for exports. */
export function createExportRoute<Query, Row>(
   config: ExportConfig<Query, Row>
) {
   return async function GET(req: Request): Promise<Response> {
      const actor = await requirePermission(req, config.section, 'read')
      if (!actor) return forbidden()

      const url = new URL(req.url)
      const format = formatSchema.safeParse(
         url.searchParams.get('format') ?? 'csv'
      )
      if (!format.success) {
         return NextResponse.json(
            { message: 'INVALID_EXPORT_FORMAT' },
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
         const maxRows = Math.min(5000, Math.max(1, config.maxRows ?? 5000))
         const [total, rows] = await Promise.all([
            config.count(query),
            config.fetch(query, maxRows),
         ])
         const { data: selectedFormat } = format
         const isXlsx = selectedFormat === 'xlsx'
         const delimiter = selectedFormat === 'csv-semicolon' ? ';' : ','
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
                  actorRole: actor.roles[0] ?? 'unknown',
                  action: 'EXPORT',
                  entityType: 'Export',
                  entityId: config.section,
                  metadata: {
                     section: config.section,
                     count: rows.length,
                     filters: params,
                  },
               })
            )
         }

         const extension = isXlsx ? 'xlsx' : 'csv'
         const filename = `${config.filenameBase}-${dayStamp()}.${extension}`
         const responseBody = isXlsx
            ? new Blob([Uint8Array.from(body as Uint8Array)])
            : (body as string)
         return new Response(responseBody, {
            headers: {
               'Content-Type': isXlsx
                  ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                  : 'text/csv; charset=utf-8',
               'Content-Disposition': `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
               'X-Total-Count': String(total),
               'X-Exported-Count': String(rows.length),
               ...(total > rows.length ? { 'X-Export-Truncated': '1' } : {}),
               'Cache-Control': 'no-store',
            },
         })
      } catch (error) {
         console.error(`${config.rateKey} failed`, error)
         return NextResponse.json({ message: 'EXPORT_FAILED' }, { status: 500 })
      }
   }
}
