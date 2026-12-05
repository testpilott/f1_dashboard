/**
 * Jolpica (Ergast-compatible) API — public surface, grouped by domain:
 *
 *   standings.ts  driver/constructor standings
 *   schedule.ts   season calendar, next/last race
 *   results.ts    race/quali/sprint results, season + circuit history, laps, pitstops
 *   career.ts     career totals, championships, seasons competed
 *   client.ts     the single shared HTTP client (internal, not re-exported)
 *
 * Import from "@/lib/api/jolpica" (this barrel); tests mock this path.
 */
export * from "./standings";
export * from "./schedule";
export * from "./results";
export * from "./career";
