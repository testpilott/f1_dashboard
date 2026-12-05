import { pathToFileURL } from "node:url";

const baseUrl = (process.env.SMOKE_BASE_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const maxAttempts = Number(process.env.SMOKE_RETRIES ?? 3);
const retryDelayMs = Number(process.env.SMOKE_RETRY_DELAY_MS ?? 1000);
const DAILY_SNAPSHOT_MAX_AGE_HOURS = Number(process.env.SMOKE_DAILY_SNAPSHOT_MAX_AGE_HOURS ?? 48);
const WEEKLY_SNAPSHOT_MAX_AGE_HOURS = Number(process.env.SMOKE_WEEKLY_SNAPSHOT_MAX_AGE_HOURS ?? 8 * 24);

// "strict" (default; production smoke): every problem fails the run.
// "ci" (pre-merge CI): problems caused by the environment rather than the
// code under test — stale committed snapshots or a degraded upstream — are
// reported as warnings so a Jolpica blip or a stuck cron can't block every
// push. Code-level problems (HTTP errors, wrong shapes, regressions) still fail.
const smokeMode = process.env.SMOKE_MODE ?? "strict";

/** Committed snapshot older than its freshness budget. */
export class SnapshotStaleError extends Error {
  constructor(message) {
    super(message);
    this.name = "SnapshotStaleError";
  }
}

/** Route answered with its documented graceful-degradation shape. */
export class UpstreamDegradedError extends Error {
  constructor(message) {
    super(message);
    this.name = "UpstreamDegradedError";
  }
}

/** "fail" or "warn" for a check error, given the smoke mode. */
export function classifyFailure(err, mode) {
  if (mode !== "ci") return "fail";
  return err instanceof SnapshotStaleError || err instanceof UpstreamDegradedError ? "warn" : "fail";
}

/** Throws UpstreamDegradedError for `{ available: false, reason }` payloads. */
export function assertNotDegraded(payload) {
  if (isObject(payload) && payload.available === false) {
    const reason = typeof payload.reason === "string" ? payload.reason : "no reason given";
    throw new UpstreamDegradedError(`route degraded: ${reason}`);
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function isNonNegativeNumberOrNull(value) {
  return value === null || (Number.isFinite(value) && value >= 0);
}

function isObject(value) {
  return value !== null && typeof value === "object";
}

function readSource(payload) {
  if (!isObject(payload) || !("source" in payload)) return null;
  return typeof payload.source === "string" ? payload.source : null;
}

function readSnapshotAgeHours(payload) {
  if (!isObject(payload) || typeof payload.snapshotAt !== "string") return null;
  const ts = Date.parse(payload.snapshotAt);
  if (!Number.isFinite(ts)) return null;
  return (Date.now() - ts) / 3.6e6;
}

export function assertSnapshotFreshness(check, payload) {
  const source = readSource(payload);
  if (source === null) {
    throw new Error("response missing required string source field");
  }

  const allowedSources = new Set(["live", "jolpica", "snapshot", "degraded-live"]);
  if (!allowedSources.has(source)) {
    throw new Error(`response source has unexpected value: ${source}`);
  }

  if (source === "jolpica" || source === "snapshot") {
    const ageHours = readSnapshotAgeHours(payload);
    if (ageHours !== null && ageHours > check.snapshotMaxAgeHours) {
      throw new SnapshotStaleError(
        `snapshot is ${ageHours.toFixed(1)}h stale (max ${check.snapshotMaxAgeHours}h) — ${check.snapshotWorkflow} workflow may be stuck`,
      );
    }
  }

  return source;
}

async function fetchJson(path) {
  const url = `${baseUrl}${path}`;
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "Accept": "application/json" },
      });

      if (!res.ok) {
        const text = await res.text();
        throw new Error(`HTTP ${res.status} for ${path}: ${text.slice(0, 300)}`);
      }

      return await res.json();
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) await sleep(retryDelayMs);
    }
  }

  throw lastError ?? new Error(`Unknown request failure for ${path}`);
}

function validateCareerPayload(driverId, payload) {
  assert(payload && typeof payload === "object", `${driverId}: payload must be an object`);
  assert(payload.driverId === driverId, `${driverId}: driverId mismatch`);
  assert(payload.career && typeof payload.career === "object", `${driverId}: missing career object`);

  const { wins, podiums, starts, fastestLaps, championships } = payload.career;
  assert(isNonNegativeNumberOrNull(wins), `${driverId}: wins must be non-negative number or null`);
  assert(isNonNegativeNumberOrNull(podiums), `${driverId}: podiums must be non-negative number or null`);
  assert(isNonNegativeNumberOrNull(starts), `${driverId}: starts must be non-negative number or null`);
  assert(isNonNegativeNumberOrNull(fastestLaps), `${driverId}: fastestLaps must be non-negative number or null`);
  assert(
    isNonNegativeNumberOrNull(championships),
    `${driverId}: championships must be non-negative number or null`,
  );

  // Guard against regressions on known champions.
  if (driverId === "hamilton") {
    assert(championships !== null, "hamilton: championships unexpectedly null");
    assert(championships >= 5, `hamilton: championships suspiciously low (${championships})`);
  }
  if (driverId === "max_verstappen") {
    assert(championships !== null, "max_verstappen: championships unexpectedly null");
    assert(championships >= 4, `max_verstappen: championships suspiciously low (${championships})`);
  }
}

export async function run() {
  const defaultSoftLatencyMs = Number(process.env.SMOKE_MAX_LATENCY_MS ?? 1500);
  const hardLatencyMs = Number(process.env.SMOKE_HARD_MAX_LATENCY_MS ?? 8000);

  const checks = [
    {
      name: "driver-career hamilton",
      maxLatencyMs: defaultSoftLatencyMs,
      expectSnapshot: true,
      snapshotMaxAgeHours: WEEKLY_SNAPSHOT_MAX_AGE_HOURS,
      snapshotWorkflow: "snapshot-weekly",
      run: async () => {
        const payload = await fetchJson("/api/driver-career?driverId=hamilton");
        validateCareerPayload("hamilton", payload);
        return payload;
      },
    },
    {
      name: "driver-career piastri",
      maxLatencyMs: defaultSoftLatencyMs,
      expectSnapshot: true,
      snapshotMaxAgeHours: WEEKLY_SNAPSHOT_MAX_AGE_HOURS,
      snapshotWorkflow: "snapshot-weekly",
      run: async () => {
        const payload = await fetchJson("/api/driver-career?driverId=piastri");
        validateCareerPayload("piastri", payload);
        return payload;
      },
    },
    {
      name: "driver-career max_verstappen",
      maxLatencyMs: defaultSoftLatencyMs,
      expectSnapshot: true,
      snapshotMaxAgeHours: WEEKLY_SNAPSHOT_MAX_AGE_HOURS,
      snapshotWorkflow: "snapshot-weekly",
      run: async () => {
        const payload = await fetchJson("/api/driver-career?driverId=max_verstappen");
        validateCareerPayload("max_verstappen", payload);
        return payload;
      },
    },
    {
      name: "standings current",
      maxLatencyMs: defaultSoftLatencyMs,
      expectSnapshot: true,
      snapshotMaxAgeHours: DAILY_SNAPSHOT_MAX_AGE_HOURS,
      snapshotWorkflow: "snapshot-daily",
      run: async () => {
        const payload = await fetchJson("/api/standings?season=current");
        assert(Array.isArray(payload.drivers), "standings: drivers must be array");
        assert(Array.isArray(payload.constructors), "standings: constructors must be array");
        return payload;
      },
    },
  ];

  const failures = [];
  const warnings = [];

  for (const check of checks) {
    const start = Date.now();
    try {
      const payload = await check.run();
      const latencyMs = Date.now() - start;
      if (latencyMs > hardLatencyMs) {
        throw new Error(`latency ${latencyMs}ms exceeded hard limit of ${hardLatencyMs}ms`);
      }

      assertNotDegraded(payload);

      if (check.expectSnapshot) {
        const source = assertSnapshotFreshness(check, payload);

        if (source === "live" || source === "degraded-live") {
          warnings.push(`${check.name}: response source=${source} (possible snapshot miss)`);
          console.warn(`WARN ${check.name}: response source=${source} (possible snapshot miss)`);
        }
      }

      const softLimitMs = Number(check.maxLatencyMs ?? defaultSoftLatencyMs);
      if (latencyMs > softLimitMs) {
        warnings.push(`${check.name}: latency ${latencyMs}ms exceeded target ${softLimitMs}ms`);
        console.warn(`WARN ${check.name}: latency ${latencyMs}ms exceeded target ${softLimitMs}ms`);
      } else {
        console.log(`PASS ${check.name} (${latencyMs}ms)`);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (classifyFailure(err, smokeMode) === "warn") {
        warnings.push(`${check.name}: ${message} (non-blocking in ${smokeMode} mode)`);
        console.warn(`WARN ${check.name}: ${message} (non-blocking in ${smokeMode} mode)`);
      } else {
        failures.push(`${check.name}: ${message}`);
        console.error(`FAIL ${check.name}: ${message}`);
      }
    }
  }

  if (failures.length > 0) {
    console.error(`\nSmoke checks failed (${failures.length}):`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exit(1);
  }

  if (warnings.length > 0) {
    console.warn(`\nSmoke checks completed with warnings (${warnings.length}):`);
    for (const warning of warnings) console.warn(`- ${warning}`);
  }

  console.log("\nAll smoke checks passed.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
