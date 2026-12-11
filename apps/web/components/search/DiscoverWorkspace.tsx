"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { CollectionPickerModal } from "@/components/library/CollectionPickerModal";
import { usePersonalLibrary } from "@/components/library/usePersonalLibrary";

const CATEGORIES = [
  { id: "", key: "all" },
  { id: "architecture", key: "architecture" },
  { id: "nature", key: "nature" },
  { id: "space", key: "space" },
  { id: "painting", key: "painting" },
  { id: "botany", key: "botany" },
  { id: "minimalism", key: "minimalism" },
  { id: "portrait", key: "portrait" }
] as const;

interface DiscoverWorkspaceProps {
  initialQuery?: string;
}

export function DiscoverWorkspace({ initialQuery = "" }: DiscoverWorkspaceProps) {
  const locale = useLocale();
  const t = useTranslations("gallery");
  const tCat = useTranslations("categories");
  const client = useMemo(() => new FramebaseClient(""), []);

  const [query, setQuery] = useState(initialQuery);
  const [mode, setMode] = useState<GalleryMode>("masonry");
  const [filters, setFilters] = useState<ActiveFilters>({
    orientation: "",
    commercial: "",
    provider: "",
    safeSearch: true
  });

  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [returnPath, setReturnPath] = useState<string>("");
  const [pickerAsset, setPickerAsset] = useState<ImageAsset | null>(null);
  const lastRecordedSearch = useRef<string>("");

  const {
    likedIds,
    savedIds,
    collections,
    toggleLike,
    toggleSave,
    createCollection,
    addToCollection,
    recordSearch,
    recordView,
    recordDownload
  } = usePersonalLibrary();

  useEffect(() => {
    const storedMode = localStorage.getItem("fb-gallery-mode");
    if (storedMode === "masonry" || storedMode === "justified" || storedMode === "grid") {
      setMode(storedMode);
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
          limit: 48,
          orientation: filters.orientation || undefined,
          commercial: filters.commercial || undefined,
          providers: filters.provider ? [filters.provider] : undefined,
          safeSearch: filters.safeSearch
        });
      }
      return client.discover(pageParam, 48);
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
  const preloadedUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!isLoading && !isFetchingNextPage && hasNextPage && items.length > 0 && items.length < 180) {
      void fetchNextPage();
    }
  }, [isLoading, isFetchingNextPage, hasNextPage, items.length, fetchNextPage]);

  useEffect(() => {
    const pages = data?.pages;
    if (!pages || pages.length === 0) return;
    const latest = pages[pages.length - 1];
    if (!latest) return;
    const queue = latest.items
      .map((asset) => asset.previewUrl || asset.thumbnailUrl)
      .filter((url): url is string => Boolean(url) && !preloadedUrlsRef.current.has(url));
    if (queue.length === 0) return;

    let cancelled = false;
    let cursor = 0;
    const workers = Math.min(6, queue.length);
    function next() {
      if (cancelled || cursor >= queue.length) return;
      const url = queue[cursor++];
      if (!url) return;
      preloadedUrlsRef.current.add(url);
      const img = new window.Image();
      img.decoding = "async";
      img.onload = next;
      img.onerror = next;
      img.src = url;
    }
    for (let i = 0; i < workers; i++) {
      next();
    }
    return () => {
      cancelled = true;
    };
  }, [data]);

  useEffect(() => {
    const trimmed = query.trim();
    const firstPage = data?.pages?.[0];
    if (!trimmed || !firstPage) return;
    const signature = JSON.stringify({ q: trimmed, filters });
    if (lastRecordedSearch.current === signature) return;
    lastRecordedSearch.current = signature;
    void recordSearch(trimmed, { ...filters }, firstPage.items.length);
  }, [query, filters, data, recordSearch]);

  const handleOpenAsset = useCallback(
    (asset: ImageAsset) => {
      const idx = items.findIndex((i) => i.id === asset.id);
      if (idx < 0) return;
      setReturnPath(window.location.pathname + window.location.search);
      setSelectedIdx(idx);
      void recordView(asset);
      window.history.pushState({ modalAsset: asset.id }, "", `/${locale}/image/${encodeURIComponent(asset.id)}`);
    },
    [items, locale, recordView]
  );

  const handleCloseModal = useCallback(() => {
    setSelectedIdx(null);
    if (returnPath) {
      window.history.replaceState(null, "", returnPath);
    }
  }, [returnPath]);

  const handleToggleLike = useCallback(
    (asset: ImageAsset) => {
      void toggleLike(asset);
    },
    [toggleLike]
  );

  const handleToggleSave = useCallback(
    (asset: ImageAsset) => {
      void toggleSave(asset);
    },
    [toggleSave]
  );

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
              className="shrink-0 rounded-full px-4 py-1.5 text-xs font-medium transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.97]"
              style={{
                backgroundColor: active ? "var(--fb-primary)" : "var(--fb-surface-container)",
                color: active ? "var(--fb-on-primary)" : "var(--fb-text-primary)",
                boxShadow: active ? "0 4px 12px color-mix(in srgb, var(--fb-primary) 28%, transparent)" : "none"
              }}
            >
              {tCat(cat.key)}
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
          className="mb-4 flex items-center gap-2.5 rounded-xl border px-3.5 py-2 text-xs"
          style={{
            borderColor: "color-mix(in srgb, var(--fb-primary) 28%, var(--fb-elevated-surface))",
            backgroundColor: "color-mix(in srgb, var(--fb-primary) 7%, var(--fb-surface))",
            color: "var(--fb-text-secondary)"
          }}
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--fb-primary)" }} />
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
            onDownload={(asset) => void recordDownload(asset)}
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
        onOpenCollectionPicker={(asset) => setPickerAsset(asset)}
        onRecordDownload={(asset) => void recordDownload(asset)}
      />

      {pickerAsset && (
        <CollectionPickerModal
          asset={pickerAsset}
          collections={collections}
          onClose={() => setPickerAsset(null)}
          onAdd={addToCollection}
          onCreate={createCollection}
        />
      )}
    </AppShell>
  );
}
