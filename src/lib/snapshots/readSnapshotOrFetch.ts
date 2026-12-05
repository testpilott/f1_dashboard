import { unstable_cache } from "next/cache";
import { readSnapshot } from "./readSnapshot";
import { adaptiveRevalidate, cacheKeySuffix, type DataClass } from "@/lib/cacheStrategy";

export interface ReadSnapshotOrFetchOptions<T> {
  /** Snapshot file basename (no .json suffix), e.g. "standings-current". */
  key: string;
  /** Live fetch function; called only on snapshot miss. */
  liveFn: () => Promise<T>;
  /** DataClass that controls the hot-tier TTL. */
  dataClass: DataClass;
}

/**
 * Cold tier (snapshot file) first, then a hot-cached live tier.
 *
 * Snapshot files ship inside each deployment and never change within one,
 * so they are read directly — NOT through `unstable_cache`. Vercel's Data
 * Cache persists across deployments; when the file read sat inside the
 * cache (keyed only by snapshot name, TTL up to 7 days), a freshly deployed
 * snapshot stayed hidden behind the previous deployment's cached copy for up
 * to a week, which is what kept Production Smoke reporting 300h+ staleness.
 *
 * Only the live fallback is cached, so a snapshot miss doesn't hit the
 * upstream on every request. On live failure it re-checks the snapshot (it
 * may have appeared mid-deploy) and only throws if both tiers fail.
 *
 * Logs "[snapshot-miss]" when the cold tier was empty and the live tier was
 * used (Phase 6 observability).
 */
export async function readSnapshotOrFetch<T>(opts: ReadSnapshotOrFetchOptions<T>): Promise<T> {
  const { key, liveFn, dataClass } = opts;

  const snapshot = await readSnapshot<T>(key);
  if (snapshot !== null) return snapshot;

  const cachedLive = unstable_cache(
    async () => {
      console.log(`[snapshot-miss] ${key} — falling through to live fetch`);
      try {
        return await liveFn();
      } catch (err) {
        // Last-resort retry of the snapshot in case it appeared between
        // the initial read and the live failure (e.g. mid-deploy).
        const second = await readSnapshot<T>(key);
        if (second !== null) {
          console.warn(`[snapshot-fallback] ${key} — live failed, served stale snapshot`);
          return second;
        }
        throw err;
      }
    },
    ["snapshot-live", key, cacheKeySuffix(dataClass)],
    { revalidate: adaptiveRevalidate(dataClass) },
  );

  return cachedLive();
}
