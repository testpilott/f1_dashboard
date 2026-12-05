import type { DriverStanding, ConstructorStanding } from "@/lib/types";
import { CURRENT_SEASON, LIMIT_CONSTRUCTORS, LIMIT_FULL_GRID } from "@/lib/api/jolpicaLimits";
import { jolpicaFetch } from "./client";

export async function getDriverStandings(season = CURRENT_SEASON): Promise<DriverStanding[]> {
  const data = await jolpicaFetch<{
    MRData: { StandingsTable: { StandingsLists: { DriverStandings: DriverStanding[] }[] } };
  }>(`/${season}/driverStandings.json?limit=${LIMIT_FULL_GRID}`);
  return data.MRData.StandingsTable.StandingsLists[0]?.DriverStandings ?? [];
}

export async function getDriverStandingsSnapshot(
  season = CURRENT_SEASON,
): Promise<{ standings: DriverStanding[]; round: number }> {
  const data = await jolpicaFetch<{
    MRData: { StandingsTable: { StandingsLists: { round?: string; DriverStandings: DriverStanding[] }[] } };
  }>(`/${season}/driverStandings.json?limit=${LIMIT_FULL_GRID}`);

  const list = data.MRData.StandingsTable.StandingsLists[0];
  const parsedRound = parseInt(list?.round ?? "0", 10);
  return {
    standings: list?.DriverStandings ?? [],
    round: Number.isNaN(parsedRound) ? 0 : parsedRound,
  };
}

export async function getConstructorStandings(season = CURRENT_SEASON): Promise<ConstructorStanding[]> {
  const data = await jolpicaFetch<{
    MRData: { StandingsTable: { StandingsLists: { ConstructorStandings: ConstructorStanding[] }[] } };
  }>(`/${season}/constructorStandings.json?limit=${LIMIT_CONSTRUCTORS}`);
  return data.MRData.StandingsTable.StandingsLists[0]?.ConstructorStandings ?? [];
}
