import { setRequestLocale } from "next-intl/server";
import type { SearchResponse } from "@framebase/shared-types";
import { DiscoverWorkspace } from "@/components/search/DiscoverWorkspace";

export const revalidate = 60;

const backendBase = (process.env.INTERNAL_API_URL || "http://127.0.0.1:8080").replace(/\/$/, "");

function trimAssetForFeed(item: SearchResponse["items"][number]) {
  return {
    ...item,
    description: item.description ? item.description.slice(0, 180) : null,
    tags: item.tags ? item.tags.slice(0, 5) : [],
    variants: [],
    provenance: undefined
  };
}

async function fetchInitialDiscover(): Promise<SearchResponse | null> {
  try {
    const res = await fetch(`${backendBase}/api/v1/discover?limit=24`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(4500)
    });
    if (!res.ok) return null;
    const data = (await res.json()) as SearchResponse;
    const trimmed = (data.items || []).map(trimAssetForFeed);
    const fast = trimmed.filter((item) => item.provider !== "cleveland");
    const heavy = trimmed.filter((item) => item.provider === "cleveland");
    return {
      ...data,
      items: [...fast, ...heavy]
    };
  } catch {
    return null;
  }
}

export default async function HomePage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const initialFeed = await fetchInitialDiscover();
  return <DiscoverWorkspace initialFeed={initialFeed} initialFetchedAt={Date.now()} />;
}
