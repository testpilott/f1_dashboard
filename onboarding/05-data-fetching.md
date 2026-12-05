# 05 — Data Fetching Layer

Every byte of upstream data flows through one factory: `createApiFetcher()`. If
you find code that calls `fetch()` directly to an external host, that's a bug.

## The factory

[src/lib/api/createApiFetcher.ts](../src/lib/api/createApiFetcher.ts):

```ts
export function createApiFetcher(
  baseUrl: string,
  serviceName: string,
  maxConcurrent: number = DEFAULT_MAX_CONCURRENT, // 2
) {
  const limiter = createConcurrencyLimiter(maxConcurrent);

  return async function apiFetch<T>(path: string, revalidate: number): Promise<T> {
    return withRetry(async () => {
      await limiter.acquire();
      try {
        const res = await fetchWithTimeout(`${baseUrl}${path}`, {
          next: { revalidate },
          headers: { Accept: "application/json" },
        });
        if (!res.ok) {
          throw new Error(`${serviceName} fetch failed: ${res.status} ${path}`);
        }
        return (await res.json()) as T;
      } finally {
        limiter.release();
      }
    });
  };
}
```

What you get for free, in order:

1. **`withRetry`** — bounded retry with jittered backoff. Up to 3 attempts on
   network errors, 429, and 5xx. Source:
   [src/lib/api/retry.ts](../src/lib/api/retry.ts).
2. **`limiter.acquire`** — per-service semaphore. Default cap is 2 in-flight
   requests per upstream. Stops a 10-driver fan-out from tripping Jolpica's
   ~4 req/s soft cap. Source:
   [src/lib/api/concurrencyLimiter.ts](../src/lib/api/concurrencyLimiter.ts).
3. **`fetchWithTimeout`** — `AbortController`-based fetch with an 8-second
   ceiling. Source:
   [src/lib/api/fetchWithTimeout.ts](../src/lib/api/fetchWithTimeout.ts).
4. **`next: { revalidate }`** — passes the TTL to Next's Data Cache.

```mermaid
flowchart LR
    Caller --> Limiter
    Limiter --> Retry
    Retry --> Timeout
    Timeout --> Next["Next Data Cache"]
    Next -->|miss| Upstream
    Next -->|hit| Caller
```

Diagram: [Mermaid (renders on GitHub)](diagrams/mermaid/data-fetching-stack.md) · [PlantUML source](diagrams/puml/data-fetching-stack.puml).

## Per-upstream wrappers

One file per upstream binds the factory to its base URL and adds parser
helpers. Open these to see real usage:

| File | Upstream | DataClass it tends to pass |
|---|---|---|
| [jolpica/](../src/lib/api/jolpica/index.ts) (`standings`, `schedule`, `results`, `career` + shared `client`) | `https://api.jolpi.ca/ergast/f1` | `seasonSchedule`, `liveStandings`, `careerStats`, `circuitRecords` |
| [openf1.ts](../src/lib/api/openf1.ts) | `https://api.openf1.org/v1` | `liveTelemetry`, `liveResults` |
| [openmeteo.ts](../src/lib/api/openmeteo.ts) | Open-Meteo forecast | `weather` |
| [wikidata.ts](../src/lib/api/wikidata.ts) | Wikidata SPARQL/REST | `socialBio` |
| [rss.ts](../src/lib/api/rss.ts) | Various RSS feeds | `newsFeed` |
| [multiviewer.ts](../src/lib/api/multiviewer.ts) | MultiViewer API | `circuitMeta`, `liveIncidents` |

Skeleton of a wrapper (paraphrased):

```ts
// src/lib/api/jolpica/client.ts (internal helper pattern)
import { createApiFetcher } from "@/lib/api/createApiFetcher";
import { adaptiveRevalidate, type DataClass } from "@/lib/cacheStrategy";

const jolpicaApi = createApiFetcher("https://api.jolpi.ca/ergast/f1", "Jolpica");

export async function jolpicaFetch<T>(path: string, dataClass: DataClass): Promise<T> {
  return jolpicaApi<T>(path, adaptiveRevalidate(dataClass));
}
```

Domain modules (`standings.ts`, `results.ts`, …) all import this one
`jolpicaFetch`, so they share a single limiter / coalescing map / pacing
clock. Callers import from the barrel, `@/lib/api/jolpica`.

Every server-side upstream request also carries an identifying
`User-Agent` (added in `fetchWithTimeout`; override with
`OUTBOUND_USER_AGENT`). Jolpica's edge has 403'd Node's default request
fingerprint since 2026-11 — do not bypass `fetchWithTimeout` with a raw
`fetch()` for upstream calls.

**The `dataClass` argument is mandatory** — that's the only knob you turn for
freshness. Never pass a raw integer.

## Jolpica helper pattern

For Jolpica fetchers, prefer shared MRData helpers instead of ad hoc envelope
unwrapping and custom pagination loops:

- `firstRaceField(data, "Results")` for `MRData.RaceTable.Races[0]?.Results ?? []`
- `firstRace(data)` for `MRData.RaceTable.Races[0] ?? null`
- `paginateMRData(fetchPage, extractRows, pageSize)` for limit/offset/total loops

Source of truth: [src/lib/api/mrData.ts](../src/lib/api/mrData.ts).

## Route helpers

[src/lib/api/routeHelpers.ts](../src/lib/api/routeHelpers.ts) exports:

```ts
badRequest(message: string)                    // 400 with { error }
notFound(message?: string)                     // 404
serverError(routeName: string, err: unknown)   // 500 with stable log key
gracefulDegradation(routeName, reason, err?, extra?) // 200 with { available:false, reason }
cachedJson(body, dataClass)                    // JSON + Cache-Control via edgeCacheControl()
```

Always use these instead of hand-rolled `NextResponse` shapes. They keep the
wire contract consistent and log a stable `routeKey` so Vercel logs are grep-able.

`routeKey` examples: `compare-season`, `driver-photos`, `projections-snapshot`.
Do **not** include query strings.

## Snapshot tier (cold cache)

A second, persistent cache layer lives **below** `unstable_cache` and **above**
the live Jolpica fetcher. Source:
[src/lib/snapshots/readSnapshotOrFetch.ts](../src/lib/snapshots/readSnapshotOrFetch.ts).

```ts
import { readSnapshotOrFetch } from "@/lib/snapshots/readSnapshotOrFetch";

const payload = await readSnapshotOrFetch({
  key: `standings-${season}`,        // matches a file in data/snapshots/
  dataClass: "liveStandings",         // drives the unstable_cache TTL
  liveFn: async () => ({ /* live Jolpica result + meta */ }),
});
```

Read order on every request:

1. **Snapshot file** — `data/snapshots/<key>.json` (committed in the repo,
   shipped inside each deployment, zero network IO). Read directly on every
   request — deliberately **not** through `unstable_cache`: Vercel's Data
   Cache persists across deployments, so a cached copy would hide a freshly
   deployed snapshot for up to the TTL (this caused week-plus staleness
   until 2026-12). See the file shapes in
   [src/lib/snapshots/types.ts](../src/lib/snapshots/types.ts).
2. **Cached live tier** — only on a snapshot miss: `liveFn()` (the Jolpica
   fetcher above) wrapped in `unstable_cache` with the DataClass TTL, so a
   miss doesn't hit upstream on every request. If `liveFn` throws (429,
   timeout), the snapshot file is re-checked as a last resort so the user
   gets *something*.

Writers live in `tools/snapshot-{daily,weekly}.ts` and run via GitHub Actions.
See [06-caching.md](06-caching.md) for the cadence and
[docs/RUNBOOK_SNAPSHOTS.md](../docs/RUNBOOK_SNAPSHOTS.md) for operations.

**When to wrap a route in `readSnapshotOrFetch`:** any read-heavy Jolpica-backed
endpoint whose data changes once a day or slower (standings, schedule,
season-results, driver-career, circuit-records). OpenF1-backed live routes do
not benefit — they need real-time data.

## Rate limiting

[src/lib/api/withRateLimit.ts](../src/lib/api/withRateLimit.ts) exposes
`rateLimited(req, routeKey)`. It returns a `NextResponse` if the request
exceeds its sliding window, or `null` if it's allowed.

```ts
export async function GET(req: NextRequest) {
  const limited = rateLimited(req, "drivers-list");
  if (limited) return limited;
  // ...
}
```

Implementation lives in [src/lib/ratelimit.ts](../src/lib/ratelimit.ts) — an
in-memory sliding window per IP. It's intentionally per-instance: Vercel
serverless functions are short-lived, so an attacker recycling instances pays
the upstream cost anyway, but on a hot instance a single client is bounded.

## Client-side fetching

Client components use **TanStack React Query 5**. Defaults are in
[src/components/providers.tsx](../src/components/providers.tsx):

```ts
new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 2 * 60 * 1000,     // 2 min
      gcTime: 10 * 60 * 1000,       // 10 min
      retry: 2,
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 10000),
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    },
  },
});
```

Override per query when the data tier demands it:

```ts
const { data } = useQuery({
  queryKey: ["telemetry", sessionKey],
  queryFn: () => fetchJson<TelemetryPayload>(`/api/telemetry?session=${sessionKey}`),
  staleTime: 5_000,
  refetchInterval: 10_000, // sub-minute polling for live data
});
```

For long-lived static-ish data, push `staleTime` up to an hour or more (driver
profiles, schedule).

`refetchOnReconnect` is intentionally disabled globally. Mobile users can hop
between towers/Wi-Fi frequently, and reconnect-triggered refetch bursts add
latency and bandwidth cost without improving perceived freshness for this app's
cache tiers.

When a page owns several related queries, extract them to a dedicated hook so
the page can focus on rendering. Example:
`src/hooks/useDriverDetails.ts` centralizes the drivers-page standings, photos,
news, season, career, and wikidata queries and returns typed slices.

Additional hook extraction examples:
- `src/hooks/useDriverComparison.ts` for compare-page standings/schedule/season/circuit queries
- `src/hooks/useCircuitData.ts` for circuit-info + race-incidents query pairing

## Server hydration pattern

When a server page already prefetches data, seed the React Query cache on the
server and wrap the client island in `HydrationBoundary` so first paint can read
from dehydrated cache without an extra round-trip.

```ts
const queryClient = new QueryClient();
queryClient.setQueryData(["standings", season], { drivers, constructors });

return (
  <HydrationBoundary state={dehydrate(queryClient)}>
    <StandingsTables season={season} />
  </HydrationBoundary>
);
```

Always keep query keys byte-for-byte aligned with the client `useQuery` keys.

## When upstream is wholly unavailable

Real example: OpenF1 returns a 403 / paywall response when a FOM live session is
in progress. The drivers page handles this by:

1. The `/api/driver-photos` route catches the failure inside its try.
2. It returns the **last known good photos** from a module-scoped variable.
3. If even that is empty, it returns `{ photos: [] }` with cache headers.
4. `DriverHeadshot` falls back to a static team-coloured silhouette.

See [Mermaid (renders on GitHub)](diagrams/mermaid/driver-photos-fallback.md) · [PlantUML source](diagrams/puml/driver-photos-fallback.puml).

This is the canonical pattern. Whenever an upstream blip would leave a section
blank, prefer **graceful degradation with a documented partial shape** over a
500.

Next: [06 — Caching Strategy](06-caching.md).
