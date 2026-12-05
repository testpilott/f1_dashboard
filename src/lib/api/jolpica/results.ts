import type {
  Race,
  RaceResult,
  QualifyingResult,
  SprintResult,
  JolpicaLap,
  JolpicaPitstop,
} from "@/lib/types";
import { LIMIT_FULL_GRID, LIMIT_MAX, LIMIT_PAGE, LIMIT_RACE_ENTRIES } from "@/lib/api/jolpicaLimits";
import { firstRaceField, paginateMRData } from "@/lib/api/mrData";
import { jolpicaFetch } from "./client";

// ─── Per-round results ────────────────────────────────────────────────────────

export async function getRaceResults(season: string, round: string): Promise<RaceResult[]> {
  const data = await jolpicaFetch<{
    MRData: { RaceTable: { Races: { Results: RaceResult[] }[] } };
  }>(`/${season}/${round}/results.json?limit=${LIMIT_RACE_ENTRIES}`, "historicalResults");
  return firstRaceField<"Results", RaceResult>(data, "Results");
}

export async function getQualifyingResults(season: string, round: string): Promise<QualifyingResult[]> {
  const data = await jolpicaFetch<{
    MRData: { RaceTable: { Races: { QualifyingResults: QualifyingResult[] }[] } };
  }>(`/${season}/${round}/qualifying.json?limit=${LIMIT_RACE_ENTRIES}`, "historicalResults");
  return firstRaceField<"QualifyingResults", QualifyingResult>(data, "QualifyingResults");
}

export async function getSprintResults(season: string, round: string): Promise<SprintResult[]> {
  const data = await jolpicaFetch<{
    MRData: { RaceTable: { Races: { SprintResults: SprintResult[] }[] } };
  }>(`/${season}/${round}/sprint.json?limit=${LIMIT_RACE_ENTRIES}`, "historicalResults");
  return firstRaceField<"SprintResults", SprintResult>(data, "SprintResults");
}

/**
 * Every sprint result in a season, as Race rows carrying `SprintResults`.
 * A season has at most ~6 sprint weekends (~120 result rows), so one
 * max-limit page always covers it — no pagination loop needed.
 */
export async function getSeasonSprintResults(season: string): Promise<Race[]> {
  const data = await jolpicaFetch<{
    MRData: { RaceTable: { Races: Race[] } };
  }>(`/${season}/sprint.json?limit=${LIMIT_MAX}`, "historicalResults");
  return data.MRData.RaceTable.Races ?? [];
}

// ─── Historical lookup ────────────────────────────────────────────────────────

/**
 * Partial season race results for projections. Intentionally limited to the
 * current full-grid page size to preserve existing projections behavior.
 */
export async function getSeasonResultsFirstPage(season: string): Promise<Race[]> {
  const data = await jolpicaFetch<{
    MRData: { RaceTable: { Races: Race[] } };
  }>(`/${season}/results.json?limit=${LIMIT_FULL_GRID}`, "historicalResults");
  return data.MRData.RaceTable.Races ?? [];
}

/**
 * Full-season race results (all rounds). Jolpica caps `results.json` at 100
 * rows server-side regardless of the requested limit, so a season past ~5
 * races needs real pagination — unlike getSeasonResultsFirstPage
 * (LIMIT_FULL_GRID) which is left unchanged to avoid altering projections'
 * behaviour.
 */
export async function getSeasonResultsAllPages(season: string): Promise<Race[]> {
  return paginateMRData(
    async (offset: number) =>
      jolpicaFetch<{
        MRData: { total: string; offset: string; limit: string; RaceTable: { Races: Race[] } };
      }>(`/${season}/results.json?limit=${LIMIT_PAGE}&offset=${offset}`, "historicalResults"),
    (page) => page.MRData.RaceTable.Races ?? [],
    LIMIT_PAGE,
  );
}

// ─── Next race helper ─────────────────────────────────────────────────────────

export async function getRaceResultsAtCircuit(season: string, circuitId: string): Promise<RaceResult[]> {
  const data = await jolpicaFetch<{
    MRData: { RaceTable: { Races: { Results: RaceResult[] }[] } };
  }>(`/${season}/circuits/${circuitId}/results.json?limit=${LIMIT_RACE_ENTRIES}`, "historicalResults");
  return firstRaceField<"Results", RaceResult>(data, "Results");
}

export async function getQualifyingResultsAtCircuit(season: string, circuitId: string): Promise<QualifyingResult[]> {
  const data = await jolpicaFetch<{
    MRData: { RaceTable: { Races: { QualifyingResults: QualifyingResult[] }[] } };
  }>(`/${season}/circuits/${circuitId}/qualifying.json?limit=${LIMIT_RACE_ENTRIES}`, "historicalResults");
  return firstRaceField<"QualifyingResults", QualifyingResult>(data, "QualifyingResults");
}

/** Returns all historical race entries for a circuit (all seasons). */
export async function getAllRaceResultsAtCircuit(circuitId: string): Promise<Race[]> {
  const races = await paginateMRData(
    async (offset: number) =>
      jolpicaFetch<{
        MRData: {
          total: string;
          offset: string;
          limit: string;
          RaceTable: { Races: Race[] };
        };
      }>(
        `/circuits/${encodeURIComponent(circuitId)}/results.json?limit=${LIMIT_PAGE}&offset=${offset}`,
        "historicalResults",
      ),
    (page) => page.MRData.RaceTable.Races ?? [],
    LIMIT_PAGE,
  );

  const racesByKey = new Map<string, Race>();

  for (const race of races) {
      const key = `${race.season}-${race.round}`;
      const existing = racesByKey.get(key);
      if (!existing) {
        racesByKey.set(key, {
          ...race,
          Results: [...(race.Results ?? [])],
        });
        continue;
      }

      const seen = new Set((existing.Results ?? []).map((r) => `${r.number}:${r.Driver?.driverId ?? ""}`));
      const incoming = (race.Results ?? []).filter(
        (r) => !seen.has(`${r.number}:${r.Driver?.driverId ?? ""}`)
      );
      existing.Results = [...(existing.Results ?? []), ...incoming];
  }

  return Array.from(racesByKey.values()).sort((a, b) => {
    const seasonDiff = parseInt(a.season, 10) - parseInt(b.season, 10);
    if (seasonDiff !== 0) return seasonDiff;
    return parseInt(a.round, 10) - parseInt(b.round, 10);
  });
}

/** Fetch all lap timing pages for a race. */
export async function getRaceLaps(year: string, round: string): Promise<JolpicaLap[]> {
  return paginateMRData(
    async (offset: number) =>
      jolpicaFetch<{
        MRData: {
          total: string;
          offset: string;
          limit: string;
          RaceTable: { Races: { Laps: JolpicaLap[] }[] };
        };
      }>(`/${year}/${round}/laps.json?limit=${LIMIT_PAGE}&offset=${offset}`, "historicalResults"),
    (page) => firstRaceField<"Laps", JolpicaLap>(page, "Laps"),
    LIMIT_PAGE,
  );
}

/** Fetch all pit-stop rows for a race. */
export async function getRacePitstops(year: string, round: string): Promise<JolpicaPitstop[]> {
  const data = await jolpicaFetch<{
    MRData: { RaceTable: { Races: { PitStops: JolpicaPitstop[] }[] } };
  }>(`/${year}/${round}/pitstops.json?limit=${LIMIT_MAX}`, "historicalResults");
  return firstRaceField<"PitStops", JolpicaPitstop>(data, "PitStops");
}
