// ─── Points system ────────────────────────────────────────────────────────────

export const POINTS_SYSTEM = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
export const SPRINT_POINTS_SYSTEM = [8, 7, 6, 5, 4, 3, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
export const FASTEST_LAP_POINT = 1; // bonus point if in top 10

// The fastest-lap bonus point existed for Grand Prix races (not sprints) from
// 2019 through 2024; F1 abolished it from the 2025 season.
export const FASTEST_LAP_BONUS_FIRST_SEASON = 2019;
export const FASTEST_LAP_BONUS_LAST_SEASON = 2024;

/** Whether a race in `season` awards the fastest-lap bonus point. */
export function fastestLapBonusApplies(season: number, isSprint: boolean): boolean {
  if (isSprint || !Number.isFinite(season)) return false;
  return season >= FASTEST_LAP_BONUS_FIRST_SEASON && season <= FASTEST_LAP_BONUS_LAST_SEASON;
}
