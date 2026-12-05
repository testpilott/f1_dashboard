import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  assertSnapshotFreshness,
  assertNotDegraded,
  classifyFailure,
  SnapshotStaleError,
  UpstreamDegradedError,
} from "../smoke-api.mjs";

describe("smoke-api failure classification", () => {
  it("fails everything in strict (production) mode", () => {
    expect(classifyFailure(new SnapshotStaleError("stale"), "strict")).toBe("fail");
    expect(classifyFailure(new UpstreamDegradedError("down"), "strict")).toBe("fail");
    expect(classifyFailure(new Error("HTTP 500 for /api/x"), "strict")).toBe("fail");
  });

  it("downgrades environmental problems to warnings in ci mode", () => {
    expect(classifyFailure(new SnapshotStaleError("stale"), "ci")).toBe("warn");
    expect(classifyFailure(new UpstreamDegradedError("down"), "ci")).toBe("warn");
  });

  it("still fails code-level problems in ci mode (HTTP errors, bad shapes)", () => {
    expect(classifyFailure(new Error("HTTP 500 for /api/x"), "ci")).toBe("fail");
    expect(classifyFailure(new Error("standings: drivers must be array"), "ci")).toBe("fail");
    expect(classifyFailure("not an error", "ci")).toBe("fail");
  });

  it("treats unknown modes as strict", () => {
    expect(classifyFailure(new SnapshotStaleError("stale"), "lenient")).toBe("fail");
  });
});

describe("smoke-api degraded payload detection", () => {
  it("throws UpstreamDegradedError with the route's reason for available:false payloads", () => {
    expect(() => assertNotDegraded({ available: false, reason: "upstream unavailable" })).toThrow(
      UpstreamDegradedError,
    );
    expect(() => assertNotDegraded({ available: false, reason: "upstream unavailable" })).toThrow(
      /upstream unavailable/,
    );
  });

  it("passes normal payloads and payloads without an available flag", () => {
    expect(() => assertNotDegraded({ available: true, drivers: [] })).not.toThrow();
    expect(() => assertNotDegraded({ drivers: [] })).not.toThrow();
  });
});

describe("smoke-api snapshot freshness", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-10T14:18:33.396Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows weekly driver-career snapshots that are newer than the weekly threshold", () => {
    expect(() =>
      assertSnapshotFreshness(
        {
          snapshotMaxAgeHours: 8 * 24,
          snapshotWorkflow: "snapshot-weekly",
        },
        {
          snapshotAt: "2026-07-06T06:54:33.396Z",
          source: "jolpica",
        },
      ),
    ).not.toThrow();
  });

  it("still fails daily-backed snapshots that exceed the 48 hour budget", () => {
    expect(() =>
      assertSnapshotFreshness(
        {
          snapshotMaxAgeHours: 48,
          snapshotWorkflow: "snapshot-daily",
        },
        {
          snapshotAt: "2026-07-06T06:54:33.396Z",
          source: "jolpica",
        },
      ),
    ).toThrow(/103\.4h stale \(max 48h\) — snapshot-daily workflow may be stuck/);
  });

  it("throws a SnapshotStaleError (so ci mode can classify it) when stale", () => {
    expect(() =>
      assertSnapshotFreshness(
        { snapshotMaxAgeHours: 48, snapshotWorkflow: "snapshot-daily" },
        { snapshotAt: "2026-07-06T06:54:33.396Z", source: "jolpica" },
      ),
    ).toThrow(SnapshotStaleError);
  });

  it("also enforces staleness when the response source is snapshot", () => {
    expect(() =>
      assertSnapshotFreshness(
        {
          snapshotMaxAgeHours: 48,
          snapshotWorkflow: "snapshot-daily",
        },
        {
          snapshotAt: "2026-07-06T06:54:33.396Z",
          source: "snapshot",
        },
      ),
    ).toThrow(/103\.4h stale \(max 48h\) — snapshot-daily workflow may be stuck/);
  });
});