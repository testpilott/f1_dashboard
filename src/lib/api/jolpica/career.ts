import { LIMIT_COUNT_ONLY, LIMIT_PAGE } from "@/lib/api/jolpicaLimits";
import { getKnownChampionshipFloor } from "@/lib/constants/knownChampionships";
import { verifyChampionships } from "@/lib/api/championshipVerification";
import { jolpicaFetch } from "./client";

async function jolpicaCareerTotal(path: string): Promise<string> {
  // Career totals only change after a race; weekly bucket is the right tier.
  const data = await jolpicaFetch<{ MRData: { total: string } }>(path, "careerStats");
  return data.MRData.total ?? "0";
}

export async function getDriverCareerWins(driverId: string): Promise<string> {
  return jolpicaCareerTotal(`/drivers/${encodeURIComponent(driverId)}/results/1.json?limit=${LIMIT_COUNT_ONLY}`);
}

export async function getDriverCareerP2(driverId: string): Promise<string> {
  return jolpicaCareerTotal(`/drivers/${encodeURIComponent(driverId)}/results/2.json?limit=${LIMIT_COUNT_ONLY}`);
}

export async function getDriverCareerP3(driverId: string): Promise<string> {
  return jolpicaCareerTotal(`/drivers/${encodeURIComponent(driverId)}/results/3.json?limit=${LIMIT_COUNT_ONLY}`);
}

export async function getDriverCareerStarts(driverId: string): Promise<string> {
  return jolpicaCareerTotal(`/drivers/${encodeURIComponent(driverId)}/results.json?limit=${LIMIT_COUNT_ONLY}`);
}

export async function getDriverCareerFastestLaps(driverId: string): Promise<string> {
  return jolpicaCareerTotal(`/drivers/${encodeURIComponent(driverId)}/fastest/1/results.json?limit=${LIMIT_COUNT_ONLY}`);
}

export async function getDriverCareerChampionships(driverId: string): Promise<string> {
  // The set of Formula 1 World Drivers' Champions is a closed, append-only
  // list (see KNOWN_CHAMPIONSHIPS). Any driver not on that list has 0 titles
  // by definition — short-circuit without touching Jolpica. This eliminates
  // the most common cause of a null championships field (an upstream blip on
  // a network call we didn't actually need to make).
  const floor = getKnownChampionshipFloor(driverId);
  if (floor === 0) return "0";

  const verified = await verifyChampionships(driverId, floor, {
    getSeasons: getDriverSeasons,
    countTitleInSeason: async (id: string, season: number) => {
      const path = `/${season}/drivers/${encodeURIComponent(id)}/driverStandings/1.json?limit=${LIMIT_COUNT_ONLY}`;
      const total = await jolpicaCareerTotal(path);
      return Number(total) > 0 ? 1 : 0;
    },
  });

  return String(verified);
}

/** Returns the list of seasons a driver competed in, oldest first. */
export async function getDriverSeasons(driverId: string): Promise<number[]> {
  const data = await jolpicaFetch<{
    MRData: { SeasonTable: { Seasons: { season: string }[] } };
  }>(`/drivers/${encodeURIComponent(driverId)}/seasons.json?limit=${LIMIT_PAGE}`, "careerStats");
  const seasons = data.MRData.SeasonTable?.Seasons ?? [];
  return seasons
    .map((s) => parseInt(s.season, 10))
    .filter((y) => !isNaN(y))
    .sort((a, b) => a - b);
}
