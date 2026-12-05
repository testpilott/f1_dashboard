/**
 * Identifying User-Agent for every server-side upstream request.
 *
 * Why this exists: from 2026-11-24 Jolpica's Cloudflare edge started
 * answering 403 to Node's built-in fetch when it sends its default request
 * fingerprint, which silently broke the snapshot workflows on GitHub-hosted
 * runners. A runner diagnostic showed the identical request with an
 * explicit User-Agent returning 200. Wikidata's usage policy also asks
 * clients to identify themselves.
 *
 * Deliberately generic (no personal/contact details). Deployments that want
 * to add contact info — recommended by Wikimedia — set `OUTBOUND_USER_AGENT`.
 */
export const DEFAULT_OUTBOUND_USER_AGENT = "f1-dashboard/0.1 (server-side data fetcher)";

function outboundUserAgent(): string {
  const override = process.env.OUTBOUND_USER_AGENT?.trim();
  return override ? override : DEFAULT_OUTBOUND_USER_AGENT;
}

/**
 * fetch() wrapper that aborts after `timeoutMs` (default 8 s).
 * Throws a DOMException with name "AbortError" on timeout.
 * Throws an Error on a non-OK (>=400) HTTP response so callers fail fast.
 * Adds an identifying User-Agent unless the caller supplied one.
 */
export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init?: RequestInit,
  timeoutMs = 8_000
): Promise<Response> {
  const headers = new Headers(init?.headers);
  if (!headers.has("user-agent")) headers.set("user-agent", outboundUserAgent());

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(input, { ...init, headers, signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Request failed: ${res.status} ${res.statusText}`.trim());
    }
    return res;
  } finally {
    clearTimeout(timer);
  }
}
