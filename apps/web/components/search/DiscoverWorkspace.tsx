"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { AlertTriangle, Compass } from "lucide-react";
import type { GalleryMode, ImageAsset } from "@framebase/shared-types";
import { FramebaseClient } from "@framebase/api-client";
import { AppShell } from "@/components/navigation/AppShell";
import { FilterBar, type ActiveFilters } from "@/components/search/FilterBar";
import { GallerySkeleton, GalleryView } from "@/components/gallery/GalleryView";
import { InfiniteFeed } from "@/components/infinite-scroll/InfiniteFeed";
import { ImageViewerModal } from "@/components/image-viewer/ImageViewerModal";

const CATEGORIES = [
  { id: "", label: "All" },
  { id: "architecture", label: "Architecture" },
  { id: "nature", label: "Nature" },
  { id: "space", label: "Space & NASA" },
  { id: "painting", label: "Fine Art" },
  { id: "botany", label: "Botany" },
  { id: "minimalism", label: "Minimalism" },
  { id: "portrait", label: "Portraits" }
];

interface DiscoverWorkspaceProps {
  initialQuery?: string;
}

export function DiscoverWorkspace({ initialQuery = "" }: DiscoverWorkspaceProps) {
  const locale = useLocale();
  const t = useTranslations("gallery");
  const client = useMemo(() => new FramebaseClient(""), []);

  const [query, setQuery] = useState(initialQuery);
  const [mode, setMode] = useState<GalleryMode>("masonry");
  const [filters, setFilters] = useState<ActiveFilters>({
    orientation: "",
    commercial: "",
    provider: "",
    safeSearch: true
  });

  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [returnPath, setReturnPath] = useState<string>("");

  useEffect(() => {
    const storedMode = localStorage.getItem("fb-gallery-mode");
    if (storedMode === "masonry" || storedMode === "justified" || storedMode === "grid") {
      setMode(storedMode);
    }
    try {
      const rawFav = localStorage.getItem("fb-guest-favorites");
      if (rawFav) {
        const parsed = JSON.parse(rawFav) as ImageAsset[];
        setSavedIds(new Set(parsed.map((p) => p.id)));
      }
      const rawLikes = localStorage.getItem("fb-guest-likes");
      if (rawLikes) {
        setLikedIds(new Set(JSON.parse(rawLikes) as string[]));
      }
    } catch {
      setSavedIds(new Set());
    }
  }, []);

  function updateMode(next: GalleryMode) {
    setMode(next);
    localStorage.setItem("fb-gallery-mode", next);
  }

  const queryKey = ["feed", query, filters];
  const {
    data,
    isLoading,
    isError,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    refetch
  } = useInfiniteQuery({
    queryKey,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const effectiveQ = query.trim();
      if (effectiveQ || filters.orientation || filters.commercial || filters.provider || !filters.safeSearch) {
        return client.search({
          q: effectiveQ || "nature",
          cursor: pageParam,
          limit: 24,
          orientation: filters.orientation || undefined,
          commercial: filters.commercial || undefined,
          providers: filters.provider ? [filters.provider] : undefined,
          safeSearch: filters.safeSearch
        });
      }
      return client.discover(pageParam, 24);
    },
    getNextPageParam: (lastPage) => (lastPage.hasMore && lastPage.nextCursor ? lastPage.nextCursor : undefined)
  });

  const items = useMemo(() => {
    const list: ImageAsset[] = [];
    const seen = new Set<string>();
    for (const page of data?.pages ?? []) {
      for (const item of page.items) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          list.push(item);
        }
      }
    }
    return list;
  }, [data]);

  const hasPartial = Boolean(data?.pages.some((p) => p.partial));

  const handleOpenAsset = useCallback(
    (asset: ImageAsset) => {
      const idx = items.findIndex((i) => i.id === asset.id);
      if (idx < 0) return;
      setReturnPath(window.location.pathname + window.location.search);
      setSelectedIdx(idx);
      window.history.pushState({ modalAsset: asset.id }, "", `/${locale}/image/${encodeURIComponent(asset.id)}`);
    },
    [items, locale]
  );

  const handleCloseModal = useCallback(() => {
    setSelectedIdx(null);
    if (returnPath) {
      window.history.replaceState(null, "", returnPath);
    }
  }, [returnPath]);

  const handleToggleLike = useCallback((asset: ImageAsset) => {
    setLikedIds((prev) => {
      const next = new Set(prev);
      if (next.has(asset.id)) {
        next.delete(asset.id);
      } else {
        next.add(asset.id);
      }
      localStorage.setItem("fb-guest-likes", JSON.stringify(Array.from(next)));
      return next;
    });
  }, []);

  const handleToggleSave = useCallback((asset: ImageAsset) => {
    setSavedIds((prev) => {
      const next = new Set(prev);
      let stored: ImageAsset[] = [];
      try {
        stored = JSON.parse(localStorage.getItem("fb-guest-favorites") || "[]") as ImageAsset[];
      } catch {
        stored = [];
      }
      if (next.has(asset.id)) {
        next.delete(asset.id);
        stored = stored.filter((s) => s.id !== asset.id);
      } else {
        next.add(asset.id);
        stored = [asset, ...stored.filter((s) => s.id !== asset.id)].slice(0, 200);
      }
      localStorage.setItem("fb-guest-favorites", JSON.stringify(stored));
      return next;
    });
  }, []);

  const activeAsset = selectedIdx !== null ? items[selectedIdx] ?? null : null;

  return (
    <AppShell initialQuery={query} onSearchSubmit={(q) => setQuery(q)}>
      <div className="flex items-center gap-2 overflow-x-auto pb-2">
        {CATEGORIES.map((cat) => {
          const active = (query === "" && cat.id === "") || query.toLowerCase() === cat.id;
          return (
            <button
              key={cat.id || "all"}
              type="button"
              onClick={() => setQuery(cat.id)}
              className="shrink-0 rounded-full px-4 py-1.5 text-xs font-medium transition-colors duration-150"
              style={{
                backgroundColor: active ? "var(--fb-primary)" : "var(--fb-surface-container)",
                color: active ? "var(--fb-on-primary)" : "var(--fb-text-primary)"
              }}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      <FilterBar
        filters={filters}
        mode={mode}
        onFiltersChange={setFilters}
        onModeChange={updateMode}
      />

      {hasPartial && (
        <div
          className="mb-4 flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs"
          style={{
            backgroundColor: "var(--fb-primary-container)",
            color: "var(--fb-on-primary-container)"
          }}
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{t("partialBanner")}</span>
        </div>
      )}

      {isLoading ? (
        <GallerySkeleton count={15} />
      ) : items.length === 0 ? (
        <div
          className="rounded-3xl border p-10 text-center"
          style={{
            backgroundColor: "var(--fb-surface-container)",
            borderColor: "var(--fb-elevated-surface)"
          }}
        >
          <Compass className="mx-auto mb-3 h-8 w-8" style={{ color: "var(--fb-primary)" }} />
          <h2 className="text-base font-semibold">{t("emptyTitle")}</h2>
          <p className="mt-1 text-xs" style={{ color: "var(--fb-text-secondary)" }}>
            {t("emptySubtitle")}
          </p>
        </div>
      ) : (
        <>
          <GalleryView
            items={items}
            mode={mode}
            likedIds={likedIds}
            savedIds={savedIds}
            onOpen={handleOpenAsset}
            onToggleLike={handleToggleLike}
            onToggleSave={handleToggleSave}
          />
          <InfiniteFeed
            hasMore={Boolean(hasNextPage)}
            isFetchingMore={isFetchingNextPage}
            error={isError}
            onLoadMore={() => fetchNextPage()}
            onRetry={() => refetch()}
          />
        </>
      )}

      <ImageViewerModal
        asset={activeAsset}
        hasPrev={selectedIdx !== null && selectedIdx > 0}
        hasNext={selectedIdx !== null && selectedIdx < items.length - 1}
        liked={activeAsset ? likedIds.has(activeAsset.id) : false}
        saved={activeAsset ? savedIds.has(activeAsset.id) : false}
        onClose={handleCloseModal}
        onPrev={() => setSelectedIdx((i) => (i !== null && i > 0 ? i - 1 : i))}
        onNext={() => setSelectedIdx((i) => (i !== null && i < items.length - 1 ? i + 1 : i))}
        onToggleLike={handleToggleLike}
        onToggleSave={handleToggleSave}
      />
    </AppShell>
  );
}
