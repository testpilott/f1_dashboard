import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fetchWithTimeout, DEFAULT_OUTBOUND_USER_AGENT } from "@/lib/api/fetchWithTimeout";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("fetchWithTimeout", () => {
  it("resolves with the response on a fast successful fetch", async () => {
    const mockRes = new Response(JSON.stringify({ ok: true }), { status: 200 });
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(mockRes);

    const res = await fetchWithTimeout("https://example.com/api");
    expect(res.status).toBe(200);
  });

  it("throws on a non-OK HTTP response so callers fail fast", async () => {
    const mockRes = new Response("Not Found", { status: 404, statusText: "Not Found" });
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(mockRes);

    await expect(fetchWithTimeout("https://example.com/api")).rejects.toThrow(/404/);
  });

  it("clears the abort timer even when the response is non-OK", async () => {
    const mockRes = new Response("", { status: 500 });
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(mockRes);

    await expect(fetchWithTimeout("https://example.com/api")).rejects.toThrow();
    // Advancing past the timeout must not trigger a late abort / unhandled rejection.
    expect(() => vi.advanceTimersByTime(10_000)).not.toThrow();
  });

  it("aborts when the timeout elapses before fetch resolves", async () => {
    // fetch hangs forever
    (fetch as ReturnType<typeof vi.fn>).mockImplementationOnce(
      (_url: string, { signal }: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () =>
            reject(new DOMException("The user aborted a request.", "AbortError"))
          );
        })
    );

    const promise = fetchWithTimeout("https://example.com/api", {}, 3_000);
    vi.advanceTimersByTime(3_000);

    await expect(promise).rejects.toMatchObject({ name: "AbortError" });
  });
});

describe("fetchWithTimeout User-Agent", () => {
  function sentHeaders(): Headers {
    const init = (fetch as ReturnType<typeof vi.fn>).mock.calls[0][1] as RequestInit;
    return new Headers(init.headers);
  }

  it("sends the default outbound User-Agent when the caller sets none (Jolpica 403s Node's default)", async () => {
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(new Response("{}", { status: 200 }));
    await fetchWithTimeout("https://example.com/api");
    expect(sentHeaders().get("user-agent")).toBe(DEFAULT_OUTBOUND_USER_AGENT);
  });

  it("keeps other caller headers alongside the User-Agent", async () => {
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(new Response("{}", { status: 200 }));
    await fetchWithTimeout("https://example.com/api", { headers: { Accept: "application/json" } });
    const headers = sentHeaders();
    expect(headers.get("accept")).toBe("application/json");
    expect(headers.get("user-agent")).toBe(DEFAULT_OUTBOUND_USER_AGENT);
  });

  it("never overrides a caller-supplied User-Agent", async () => {
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(new Response("{}", { status: 200 }));
    await fetchWithTimeout("https://example.com/api", { headers: { "User-Agent": "custom/1.0" } });
    expect(sentHeaders().get("user-agent")).toBe("custom/1.0");
  });

  it("uses the OUTBOUND_USER_AGENT env override when set", async () => {
    vi.stubEnv("OUTBOUND_USER_AGENT", "f1-dashboard/0.1 (contact: ops@example.com)");
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(new Response("{}", { status: 200 }));
    await fetchWithTimeout("https://example.com/api");
    expect(sentHeaders().get("user-agent")).toBe("f1-dashboard/0.1 (contact: ops@example.com)");
    vi.unstubAllEnvs();
  });

  it("ignores a blank env override and falls back to the default", async () => {
    vi.stubEnv("OUTBOUND_USER_AGENT", "   ");
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(new Response("{}", { status: 200 }));
    await fetchWithTimeout("https://example.com/api");
    expect(sentHeaders().get("user-agent")).toBe(DEFAULT_OUTBOUND_USER_AGENT);
    vi.unstubAllEnvs();
  });
});
