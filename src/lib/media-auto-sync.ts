import { saveMediaAsset } from '@/lib/media-assets'
import {
   type MediaProviderId,
   configuredMediaProviders,
   listProviderMedia,
} from '@/lib/media-provider'

/**
 * The explorer reads the indexed `MediaAsset` table, so a file that exists
 * only in Blob/Cloudinary (uploaded before indexing, or outside the panel)
 * stayed invisible until an operator pressed «همگام‌سازی» — the library
 * opened on «۰ فایل» while the store held files. Listing now reconciles
 * first, throttled so provider APIs are not hit on every request.
 *
 * Throttle state is per process (anchored to `globalThis`, like the session
 * store, so route bundles share it): each instance syncs at most once per
 * interval, concurrent listings share one in-flight sync, and the upserts
 * are idempotent, so overlapping instances cannot duplicate rows. A failed
 * attempt also starts the interval — a broken provider must not be retried
 * on every page load; the manual sync button remains the immediate retry.
 */
export const MEDIA_AUTO_SYNC_INTERVAL_MS = 5 * 60_000

/* Same bound the manual sync loop uses in the explorer UI. */
const MAX_PROVIDER_PAGES = 100

export type MediaAutoSyncStatus =
   'synced' | 'skipped' | 'failed' | 'unconfigured'

export interface MediaAutoSyncResult {
   status: MediaAutoSyncStatus
   /** ISO time of the last fully successful reconciliation, if any. */
   lastSyncedAt: string | null
   imported: number
}

interface AutoSyncState {
   lastAttemptAt: number | null
   lastSyncedAt: number | null
   inFlight: Promise<MediaAutoSyncResult> | null
}

const STATE_KEY = Symbol.for('avalunashop.media-auto-sync')

function state(): AutoSyncState {
   const holder = globalThis as unknown as Record<
      symbol,
      AutoSyncState | undefined
   >
   holder[STATE_KEY] ??= {
      lastAttemptAt: null,
      lastSyncedAt: null,
      inFlight: null,
   }
   return holder[STATE_KEY]
}

async function syncProvider(
   provider: MediaProviderId,
   actorId: string
): Promise<number> {
   let cursor: string | undefined
   let imported = 0
   for (let page = 0; page < MAX_PROVIDER_PAGES; page += 1) {
      const result = await listProviderMedia(provider, cursor)
      for (const asset of result.assets) {
         await saveMediaAsset({ ...asset, uploadedBy: actorId }, actorId)
         imported += 1
      }
      if (!result.nextCursor) break
      cursor = result.nextCursor
   }
   return imported
}

async function runSync(
   actorId: string,
   now: number
): Promise<MediaAutoSyncResult> {
   const current = state()
   let providers: MediaProviderId[]
   try {
      providers = await configuredMediaProviders()
   } catch (error) {
      console.error('[MEDIA_AUTO_SYNC]', error)
      return {
         status: 'failed',
         lastSyncedAt: isoOrNull(current.lastSyncedAt),
         imported: 0,
      }
   }
   if (providers.length === 0) {
      return {
         status: 'unconfigured',
         lastSyncedAt: isoOrNull(current.lastSyncedAt),
         imported: 0,
      }
   }

   /* One provider failing must not hide the other's files: import what
      answers, report the failure, and let the listing proceed either way. */
   let imported = 0
   let failed = false
   for (const provider of providers) {
      try {
         imported += await syncProvider(provider, actorId)
      } catch (error) {
         failed = true
         console.error('[MEDIA_AUTO_SYNC]', provider, error)
      }
   }
   if (!failed) current.lastSyncedAt = now
   return {
      status: failed ? 'failed' : 'synced',
      lastSyncedAt: isoOrNull(current.lastSyncedAt),
      imported,
   }
}

function isoOrNull(value: number | null): string | null {
   return value === null ? null : new Date(value).toISOString()
}

/**
 * Reconcile every configured provider into the index when the throttle
 * allows. Never throws: a provider outage degrades to the already-indexed
 * listing instead of breaking the explorer.
 */
export function autoSyncMediaProviders(
   actorId: string,
   now: number = Date.now()
): Promise<MediaAutoSyncResult> {
   const current = state()
   if (current.inFlight) return current.inFlight
   if (
      current.lastAttemptAt !== null &&
      now - current.lastAttemptAt < MEDIA_AUTO_SYNC_INTERVAL_MS
   ) {
      return Promise.resolve({
         status: 'skipped',
         lastSyncedAt: isoOrNull(current.lastSyncedAt),
         imported: 0,
      })
   }
   current.lastAttemptAt = now
   current.inFlight = runSync(actorId, now).finally(() => {
      current.inFlight = null
   })
   return current.inFlight
}

/** Test seam: module state must not leak between cases. */
export function resetMediaAutoSyncForTests() {
   const current = state()
   current.lastAttemptAt = null
   current.lastSyncedAt = null
   current.inFlight = null
}
