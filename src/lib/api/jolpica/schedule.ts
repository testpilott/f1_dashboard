import type { Race } from "@/lib/types";
import { CURRENT_SEASON, LIMIT_FULL_GRID, LIMIT_RACE_ENTRIES } from "@/lib/api/jolpicaLimits";
import { firstRace } from "@/lib/api/mrData";
import { jolpicaFetch } from "./client";

export async function getSchedule(season = CURRENT_SEASON): Promise<Race[]> {
  const data = await jolpicaFetch<{
    MRData: { RaceTable: { Races: Race[] } };
  }>(`/${season}.json?limit=${LIMIT_FULL_GRID}`, "raceSchedule");
  return data.MRData.RaceTable.Races ?? [];
}

export async function getNextRace(): Promise<Race | null> {
  const data = await jolpicaFetch<{
    MRData: { RaceTable: { Races: Race[] } };
  }>("/current/next.json");
  return firstRace(data);
}

export async function getLastRace(): Promise<Race | null> {
  const data = await jolpicaFetch<{
    MRData: { RaceTable: { Races: Race[] } };
  }>(`/current/last/results.json?limit=${LIMIT_RACE_ENTRIES}`);
  return firstRace(data);
}

export async function getLastRaceInSeason(season = CURRENT_SEASON): Promise<Race | null> {
  const data = await jolpicaFetch<{
    MRData: { RaceTable: { Races: Race[] } };
  }>(`/${season}/last/results.json?limit=${LIMIT_RACE_ENTRIES}`);
  return firstRace(data);
}
