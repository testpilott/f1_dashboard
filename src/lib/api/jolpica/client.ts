/**
 * The single shared Jolpica (Ergast-compatible) HTTP client.
 *
 * Every domain module (standings, schedule, results, career) MUST fetch
 * through `jolpicaFetch` so they share one createApiFetcher instance —
 * i.e. one concurrency limiter, one request-coalescing map and one pacing
 * clock. A second instance would silently double the burst rate against
 * Jolpica's limits. Not re-exported from the barrel: internal plumbing.
 */
import { adaptiveRevalidate, type DataClass } from "@/lib/cacheStrategy";
import { createApiFetcher } from "@/lib/api/createApiFetcher";

const JOLPICA_BASE = "https://api.jolpi.ca/ergast/f1";
// Background snapshot writers set JOLPICA_FETCH_TIMEOUT_MS (e.g. 30000) so a
// large season-results payload or a slow/tarpitted upstream doesn't abort on
// the 8 s user-request default. Unset in production → default applies.
const JOLPICA_TIMEOUT_MS = Number(process.env.JOLPICA_FETCH_TIMEOUT_MS) || undefined;
// Snapshot writers also set these to respect Jolpica's rate limits (burst
// ~4 req/s plus an hourly quota, shared with every other tenant of a
// GitHub-hosted runner's egress IP). Unset in production → unpaced, default
// retries. See .github/workflows/snapshot-*.yml.
const jolpicaApi = createApiFetcher(JOLPICA_BASE, "Jolpica", undefined, JOLPICA_TIMEOUT_MS, {
  minIntervalMs: Number(process.env.JOLPICA_MIN_INTERVAL_MS) || undefined,
  retry: {
    maxAttempts: Number(process.env.JOLPICA_RETRY_ATTEMPTS) || undefined,
    baseBackoffMs: Number(process.env.JOLPICA_RETRY_BASE_MS) || undefined,
  },
});

export async function jolpicaFetch<T>(path: string, dataClass: DataClass = "liveStandings"): Promise<T> {
  return jolpicaApi<T>(path, adaptiveRevalidate(dataClass));
}
