import { useSyncExternalStore } from "react";

/**
 * Shared 1-second clock store.
 *
 * `useSyncExternalStore` requires `getSnapshot` to return a cached value:
 * React reads it more than once per render to detect tearing, and a value
 * that changes between those reads (as a bare `Date.now()` does) triggers a
 * "getSnapshot should be cached" warning and can loop. So the time lives in
 * one module-level value, advanced by a single interval shared by every
 * subscriber and stopped when the last one unmounts.
 */
const TICK_MS = 1000;

let currentNow = Date.now();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function tick() {
  currentNow = Date.now();
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (timer === null) {
    // Refresh before ticking: after a quiet period the cached value is stale,
    // and React re-checks the snapshot right after subscribing.
    currentNow = Date.now();
    timer = setInterval(tick, TICK_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };
}

function getSnapshot(): number {
  // No subscribers means no ticking; refresh a stale value so the first
  // render of a newly mounting consumer isn't minutes out of date. Only when
  // a full tick old, so React's back-to-back consistency reads still agree.
  if (timer === null) {
    const now = Date.now();
    if (now - currentNow >= TICK_MS) currentNow = now;
  }
  return currentNow;
}

/**
 * Returns the current timestamp (ms since epoch), updated every second.
 * Returns null during SSR so callers can suppress server-rendered output.
 */
export function useNow(): number | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

/** Test-only: number of running clock intervals (0 or 1). */
export function _activeNowTimers(): number {
  return timer === null ? 0 : 1;
}
