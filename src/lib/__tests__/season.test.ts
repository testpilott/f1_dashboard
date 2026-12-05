import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// season.ts derives the current year once at module load, so tests load it
// at a frozen instant. Without this, every "2026" assertion below would have
// started failing on 2027-03-01.
type SeasonModule = typeof import("@/lib/season");

async function loadSeasonAt(iso: string): Promise<SeasonModule> {
  vi.setSystemTime(new Date(iso));
  vi.resetModules();
  return import("@/lib/season");
}

let normalizeSeason: SeasonModule["normalizeSeason"];
let isValidSeasonParam: SeasonModule["isValidSeasonParam"];
let seasonLabel: SeasonModule["seasonLabel"];
let SEASON_OPTIONS: SeasonModule["SEASON_OPTIONS"];
let RECENT_SEASONS: SeasonModule["RECENT_SEASONS"];

beforeAll(async () => {
  vi.useFakeTimers();
  ({ normalizeSeason, isValidSeasonParam, seasonLabel, SEASON_OPTIONS, RECENT_SEASONS } =
    await loadSeasonAt("2026-12-05T12:00:00Z"));
});

afterAll(() => {
  vi.useRealTimers();
});

describe("season rollover", () => {
  it("keeps the prior season current through February (pre-season)", async () => {
    const m = await loadSeasonAt("2027-02-28T23:59:59Z");
    expect(m.CURRENT_SEASON_YEAR).toBe(2026);
    expect(m.normalizeSeason("2026")).toBe("current");
    expect(m.isValidSeasonParam("2027")).toBe(false);
  });

  it("rolls the current season over on March 1", async () => {
    const m = await loadSeasonAt("2027-03-01T00:00:00Z");
    expect(m.CURRENT_SEASON_YEAR).toBe(2027);
    expect(m.normalizeSeason("2027")).toBe("current");
    expect(m.normalizeSeason("2026")).toBe("2026");
    expect(m.seasonLabel("current")).toBe("2027 (current)");
    expect(m.SEASON_OPTIONS[0]).toBe("2027");
  });
});

describe("normalizeSeason", () => {
  it("returns 'current' for null", () => {
    expect(normalizeSeason(null)).toBe("current");
  });

  it("returns 'current' for '2026' (current year)", () => {
    expect(normalizeSeason("2026")).toBe("current");
  });

  it("returns 'current' for literal 'current'", () => {
    expect(normalizeSeason("current")).toBe("current");
  });

  it("returns the year string for valid historical years", () => {
    expect(normalizeSeason("2023")).toBe("2023");
    expect(normalizeSeason("2020")).toBe("2020");
    expect(normalizeSeason("1950")).toBe("1950");
  });

  it("returns 'current' for invalid string", () => {
    expect(normalizeSeason("abcd")).toBe("current");
    expect(normalizeSeason("")).toBe("current");
  });

  it("returns 'current' for year out of range", () => {
    expect(normalizeSeason("1899")).toBe("current");
    expect(normalizeSeason("2099")).toBe("current");
  });

  it("returns 'current' for injection attempts", () => {
    expect(normalizeSeason("2023 OR 1=1")).toBe("current");
    expect(normalizeSeason("'; DROP TABLE--")).toBe("current");
  });
});

describe("isValidSeasonParam", () => {
  it("accepts 'current'", () => {
    expect(isValidSeasonParam("current")).toBe(true);
  });

  it("accepts valid 4-digit years in range", () => {
    expect(isValidSeasonParam("2023")).toBe(true);
    expect(isValidSeasonParam("1950")).toBe(true);
    expect(isValidSeasonParam("2026")).toBe(true);
  });

  it("rejects non-4-digit strings", () => {
    expect(isValidSeasonParam("abcd")).toBe(false);
    expect(isValidSeasonParam("")).toBe(false);
    expect(isValidSeasonParam("202")).toBe(false);
    expect(isValidSeasonParam("20234")).toBe(false);
  });

  it("rejects years out of range", () => {
    expect(isValidSeasonParam("1899")).toBe(false);
    expect(isValidSeasonParam("2099")).toBe(false);
  });
});

describe("seasonLabel", () => {
  it("returns year + '(current)' for 'current'", () => {
    expect(seasonLabel("current")).toBe("2026 (current)");
  });

  it("returns year + '(current)' for '2026'", () => {
    expect(seasonLabel("2026")).toBe("2026 (current)");
  });

  it("returns the year as-is for historical years", () => {
    expect(seasonLabel("2023")).toBe("2023");
    expect(seasonLabel("2020")).toBe("2020");
  });
});

describe("SEASON_OPTIONS", () => {
  it("starts with the current year", () => {
    expect(SEASON_OPTIONS[0]).toBe("2026");
  });

  it("contains 2023", () => {
    expect(SEASON_OPTIONS).toContain("2023");
  });

  it("contains 1950", () => {
    expect(SEASON_OPTIONS).toContain("1950");
  });

  it("is sorted descending", () => {
    expect(Number(SEASON_OPTIONS[0])).toBeGreaterThan(Number(SEASON_OPTIONS[1]));
  });
});

describe("RECENT_SEASONS", () => {
  it("contains 6 seasons", () => {
    expect(RECENT_SEASONS).toHaveLength(6);
  });

  it("starts at the same season as SEASON_OPTIONS", () => {
    expect(RECENT_SEASONS[0]).toBe(SEASON_OPTIONS[0]);
  });
});
