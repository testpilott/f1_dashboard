import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useUrlTab } from "@/hooks/useUrlTab";

const { navState, replaceMock } = vi.hoisted(() => ({
  navState: { query: "" },
  replaceMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/projections",
  useRouter: () => ({ replace: replaceMock }),
  useSearchParams: () => new URLSearchParams(navState.query),
}));

const VIEWS = ["drivers", "constructors"] as const;

beforeEach(() => {
  navState.query = "";
  replaceMock.mockReset();
});

describe("useUrlTab", () => {
  it("falls back to the default tab when the param is absent", () => {
    const { result } = renderHook(() => useUrlTab("view", VIEWS, "drivers"));
    expect(result.current[0]).toBe("drivers");
  });

  it("reads an allowed tab from the URL", () => {
    navState.query = "view=constructors";
    const { result } = renderHook(() => useUrlTab("view", VIEWS, "drivers"));
    expect(result.current[0]).toBe("constructors");
  });

  it("ignores unknown / injected values and uses the default", () => {
    navState.query = "view=%3Cscript%3E";
    const { result } = renderHook(() => useUrlTab("view", VIEWS, "drivers"));
    expect(result.current[0]).toBe("drivers");
  });

  it("switches immediately and writes the param to the URL", () => {
    const { result } = renderHook(() => useUrlTab("view", VIEWS, "drivers"));
    act(() => result.current[1]("constructors"));
    expect(result.current[0]).toBe("constructors");
    expect(replaceMock).toHaveBeenCalledWith("/projections?view=constructors", { scroll: false });
  });

  it("removes the param when switching back to the default, preserving other params", () => {
    navState.query = "view=constructors&season=2025";
    const { result } = renderHook(() => useUrlTab("view", VIEWS, "drivers"));
    act(() => result.current[1]("drivers"));
    expect(replaceMock).toHaveBeenCalledWith("/projections?season=2025", { scroll: false });
  });

  it("follows the URL when it changes externally (back/forward navigation)", () => {
    const { result, rerender } = renderHook(() => useUrlTab("view", VIEWS, "drivers"));
    expect(result.current[0]).toBe("drivers");
    navState.query = "view=constructors";
    rerender();
    expect(result.current[0]).toBe("constructors");
  });
});
