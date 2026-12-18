import { setRequestLocale } from "next-intl/server";
import type { SearchResponse } from "@framebase/shared-types";
import { DiscoverWorkspace } from "@/components/search/DiscoverWorkspace";

const backendBase = (process.env.INTERNAL_API_URL || "http://127.0.0.1:8080").replace(/\/$/, "");

async function fetchInitialSearch(q: string): Promise<SearchResponse | null> {
  try {
    const url = q
      ? `${backendBase}/api/v1/search?q=${encodeURIComponent(q)}&limit=36&safeSearch=true`
      : `${backendBase}/api/v1/discover?limit=36`;
    const res = await fetch(url, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(4500)
    });
    if (!res.ok) return null;
    return (await res.json()) as SearchResponse;
  } catch {
    return null;
  }
}

export default async function SearchPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  setRequestLocale(locale);
  const q = (query.q || "").trim();
  const initialFeed = await fetchInitialSearch(q);
  return (
    <DiscoverWorkspace
      initialQuery={q}
      initialFeed={initialFeed}
      initialFetchedAt={Date.now()}
    />
  );
}
