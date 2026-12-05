import { beforeEach, describe, expect, it, vi } from "vitest";

// Memoizing unstable_cache mock: like Vercel's Data Cache, an entry outlives
// the request — and the deployment — that created it. A pass-through mock
// could not catch snapshot files hiding behind a stale cache entry.
const { mockReadSnapshot, cacheStore } = vi.hoisted(() => ({
  mockReadSnapshot: vi.fn(),
  cacheStore: new Map<string, Promise<unknown>>(),
}));

vi.mock("next/cache", () => ({
  unstable_cache:
    (fn: () => Promise<unknown>, keyParts: string[]) =>
    () => {
      const k = keyParts.join("|");
      if (!cacheStore.has(k)) cacheStore.set(k, fn());
      return cacheStore.get(k);
    },
}));

vi.mock("@/lib/snapshots/readSnapshot", () => ({
  readSnapshot: mockReadSnapshot,
}));

import { readSnapshotOrFetch } from "@/lib/snapshots/readSnapshotOrFetch";

describe("readSnapshotOrFetch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cacheStore.clear();
  });

  it("serves a newly deployed snapshot immediately (no cross-deploy staleness)", async () => {
    // Deployment 1 ships the Nov 23 snapshot; a request reads it.
    mockReadSnapshot.mockResolvedValue({ snapshotAt: "2026-11-23T05:30:00Z", source: "jolpica" });
    const liveFn = vi.fn();
    await readSnapshotOrFetch({ key: "driver-career-hamilton", liveFn, dataClass: "careerStats" });

    // Deployment 2 ships a fresh file. The persistent cache entry from
    // deployment 1 must not mask it (it did, for up to the 7-day TTL).
    mockReadSnapshot.mockResolvedValue({ snapshotAt: "2026-12-05T21:16:00Z", source: "jolpica" });
    const result = await readSnapshotOrFetch({ key: "driver-career-hamilton", liveFn, dataClass: "careerStats" });

    expect(result).toEqual({ snapshotAt: "2026-12-05T21:16:00Z", source: "jolpica" });
    expect(liveFn).not.toHaveBeenCalled();
  });

  it("still caches the live fallback so a snapshot miss doesn't hit upstream per request", async () => {
    mockReadSnapshot.mockResolvedValue(null);
    vi.spyOn(console, "log").mockImplementation(() => {});
    const liveFn = vi.fn().mockResolvedValue({ source: "live" });

    await readSnapshotOrFetch({ key: "circuit-records-spa", liveFn, dataClass: "circuitRecords" });
    await readSnapshotOrFetch({ key: "circuit-records-spa", liveFn, dataClass: "circuitRecords" });

    expect(liveFn).toHaveBeenCalledTimes(1);
  });

  it("returns snapshot when present without calling live fn", async () => {
    const snapshot = { drivers: [], constructors: [], snapshotAt: "2026-06-01T05:00:00Z", source: "jolpica" };
    mockReadSnapshot.mockResolvedValue(snapshot);
    const liveFn = vi.fn();

    const result = await readSnapshotOrFetch({
      key: "standings-current",
      liveFn,
      dataClass: "liveStandings",
    });

    expect(result).toEqual(snapshot);
    expect(liveFn).not.toHaveBeenCalled();
  });

  it("calls live fn and returns live result when snapshot is absent", async () => {
    mockReadSnapshot.mockResolvedValue(null);
    const liveData = { drivers: [{ position: "1" }], constructors: [], source: "live" };
    const liveFn = vi.fn().mockResolvedValue(liveData);

    const result = await readSnapshotOrFetch({
      key: "standings-current",
      liveFn,
      dataClass: "liveStandings",
    });

    expect(liveFn).toHaveBeenCalledOnce();
    expect(result).toEqual(liveData);
  });

  it("logs [snapshot-miss] when cold tier is empty and live fn is used", async () => {
    mockReadSnapshot.mockResolvedValue(null);
    const liveFn = vi.fn().mockResolvedValue({ source: "live" });
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    await readSnapshotOrFetch({ key: "standings-current", liveFn, dataClass: "liveStandings" });

    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining("[snapshot-miss] standings-current"),
    );
    consoleSpy.mockRestore();
  });

  it("returns stale snapshot when snapshot absent and live fn throws", async () => {
    // First read: null (miss). Second read after live failure: stale snapshot.
    const staleSnapshot = { drivers: [], constructors: [], snapshotAt: "stale", source: "jolpica" };
    mockReadSnapshot
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(staleSnapshot);

    const liveFn = vi.fn().mockRejectedValue(new Error("Jolpica 429"));
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "log").mockImplementation(() => {});

    const result = await readSnapshotOrFetch({
      key: "standings-current",
      liveFn,
      dataClass: "liveStandings",
    });

    expect(result).toEqual(staleSnapshot);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("[snapshot-fallback]"));
    warnSpy.mockRestore();
  });

  it("rethrows when both cold tier and live fn fail", async () => {
    mockReadSnapshot.mockResolvedValue(null); // both reads return null
    const liveFn = vi.fn().mockRejectedValue(new Error("upstream down"));
    vi.spyOn(console, "log").mockImplementation(() => {});

    await expect(
      readSnapshotOrFetch({ key: "standings-current", liveFn, dataClass: "liveStandings" }),
    ).rejects.toThrow("upstream down");
  });

  it("does not call live fn when snapshot present even if live would throw", async () => {
    const snapshot = { races: [], snapshotAt: "2026-06-01T05:00:00Z", source: "jolpica" };
    mockReadSnapshot.mockResolvedValue(snapshot);
    const liveFn = vi.fn().mockRejectedValue(new Error("should not be called"));

    const result = await readSnapshotOrFetch({
      key: "schedule-current",
      liveFn,
      dataClass: "raceSchedule",
    });

    expect(result).toEqual(snapshot);
    expect(liveFn).not.toHaveBeenCalled();
  });
});
