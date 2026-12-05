"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * Tab state backed by a URL search param, so a tab is linkable and survives
 * reloads / back-forward navigation.
 *
 * Local state gives an instant switch on click; the URL is then updated via
 * `router.replace`. External URL changes are folded back in during render
 * (React's "adjust state when a prop changes" pattern) rather than in an
 * effect, which would cause an extra cascading render
 * (react-hooks/set-state-in-effect).
 *
 * Values not in `allowed` fall back to `fallback`, so a hand-edited or
 * malicious param can never select a non-existent tab. The default tab is
 * represented by the param's absence to keep URLs clean.
 */
export function useUrlTab<T extends string>(
  param: string,
  allowed: readonly T[],
  fallback: T,
): [T, (next: string) => void] {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const normalize = (value: string | null): T =>
    (allowed as readonly string[]).includes(value ?? "") ? (value as T) : fallback;

  const urlTab = normalize(searchParams.get(param));
  const [tab, setTab] = useState<T>(urlTab);
  const [lastUrlTab, setLastUrlTab] = useState<T>(urlTab);

  if (urlTab !== lastUrlTab) {
    setLastUrlTab(urlTab);
    setTab(urlTab);
  }

  function selectTab(next: string) {
    const normalized = normalize(next);
    setTab(normalized);

    const params = new URLSearchParams(searchParams.toString());
    if (normalized === fallback) params.delete(param);
    else params.set(param, normalized);

    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  return [tab, selectTab];
}
