import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useNow, _activeNowTimers } from "@/lib/hooks/useNow";

const T0 = new Date("2026-12-05T12:00:00.000Z").getTime();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useNow", () => {
  it("returns the current time once mounted", () => {
    const { result } = renderHook(() => useNow());
    expect(result.current).toBe(T0);
  });

  it("returns a stable snapshot between ticks (no new value on re-render)", () => {
    // React requires getSnapshot to be cached: an uncached Date.now() changes
    // between React's consistency reads and can trigger a render loop.
    const { result, rerender } = renderHook(() => useNow());
    const first = result.current;
    vi.setSystemTime(T0 + 400); // clock moves, but no tick has fired
    rerender();
    expect(result.current).toBe(first);
  });

  it("advances once per second tick", () => {
    const { result } = renderHook(() => useNow());
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current).toBe(T0 + 1000);
  });

  it("shares a single interval across many consumers and stops it when all unmount", () => {
    const a = renderHook(() => useNow());
    const b = renderHook(() => useNow());
    const c = renderHook(() => useNow());
    expect(_activeNowTimers()).toBe(1);

    a.unmount();
    b.unmount();
    expect(_activeNowTimers()).toBe(1);
    c.unmount();
    expect(_activeNowTimers()).toBe(0);
  });

  it("is fresh for a consumer that mounts long after the module loaded", () => {
    const first = renderHook(() => useNow());
    first.unmount(); // interval stops; cached value goes stale
    vi.setSystemTime(T0 + 10 * 60 * 1000);
    const later = renderHook(() => useNow());
    expect(later.result.current).toBe(T0 + 10 * 60 * 1000);
    later.unmount();
  });
});
