"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { AlertTriangle, Compass } from "lucide-react";
import type { GalleryMode, ImageAsset, SearchResponse } from "@framebase/shared-types";
import { FramebaseClient } from "@framebase/api-client";
import { useAuth } from "@/components/auth/AuthProvider";
import { AppShell } from "@/components/navigation/AppShell";
import {
  isGalleryMode,
  readStoredDiscoverFilters,
  readStoredGalleryMode,
  readStoredSafeSearch,
  writeStoredDiscoverFilters,
  writeStoredGalleryMode,
  writeStoredSafeSearch
} from "@/components/preferences/preferences";
import { FilterBar, type ActiveFilters } from "@/components/search/FilterBar";
import { GallerySkeleton, GalleryView } from "@/components/gallery/GalleryView";
import { Pagination } from "@/components/pagination/Pagination";
import { usePersonalLibrary } from "@/components/library/usePersonalLibrary";

const ImageViewerModal = dynamic(
  () => import("@/components/image-viewer/ImageViewerModal").then((m) => m.ImageViewerModal),
  { ssr: false }
);

const CollectionPickerModal = dynamic(
  () => import("@/components/library/CollectionPickerModal").then((m) => m.CollectionPickerModal),
  { ssr: false }
);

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
  initialFeed?: SearchResponse | null;
  initialFetchedAt?: number;
}

export function DiscoverWorkspace({
  initialQuery = "",
  initialFeed = null,
  initialFetchedAt
}: DiscoverWorkspaceProps) {
  const locale = useLocale();
  const t = useTranslations("gallery");
  const tCat = useTranslations("categories");
  const tSeo = useTranslations("seo");
  const client = useMemo(() => new FramebaseClient(""), []);
  const { user, loading: authLoading, apiFetch } = useAuth();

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
  const [currentPage, setCurrentPage] = useState(1);
  const [pageCursors, setPageCursors] = useState<Array<string | undefined>>(() =>
    initialFeed?.hasMore && initialFeed.nextCursor ? [undefined, initialFeed.nextCursor] : [undefined]
  );
  const lastRecordedSearch = useRef<string>("");
  const localPrefsApplied = useRef(false);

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
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    if (localPrefsApplied.current) return;
    localPrefsApplied.current = true;

    if (!initialQuery && typeof window !== "undefined") {
      const urlQ = new URLSearchParams(window.location.search).get("q")?.trim();
      if (urlQ) {
        setQuery(urlQ);
      }
    }

    const storedMode = readStoredGalleryMode();
    if (storedMode !== "masonry") {
      setMode(storedMode);
    }
    const storedSafeSearch = readStoredSafeSearch();
    const storedFilters = readStoredDiscoverFilters();
    if (
      storedFilters.orientation ||
      storedFilters.commercial ||
      storedFilters.provider ||
      storedSafeSearch !== true
    ) {
      setFilters({
        ...storedFilters,
        safeSearch: storedSafeSearch
      });
    }
  }, [initialQuery]);

  useEffect(() => {
    if (authLoading || !user) return;

    let cancelled = false;
    void apiFetch("/api/v1/me/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((settings: { safeSearch?: boolean; galleryMode?: string } | null) => {
        if (cancelled || !settings) return;
        if (typeof settings.safeSearch === "boolean") {
          writeStoredSafeSearch(settings.safeSearch);
          setFilters((prev) =>
            prev.safeSearch === settings.safeSearch
              ? prev
              : { ...prev, safeSearch: Boolean(settings.safeSearch) }
          );
        }
        if (isGalleryMode(settings.galleryMode)) {
          const nextMode = settings.galleryMode;
          writeStoredGalleryMode(nextMode);
          setMode((prev) => (prev === nextMode ? prev : nextMode));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, user, apiFetch]);

  function updateMode(next: GalleryMode) {
    setMode(next);
    writeStoredGalleryMode(next);
    if (user) {
      void apiFetch("/api/v1/me/settings", {
        method: "PATCH",
        body: JSON.stringify({ galleryMode: next })
      });
    }
  }

  function updateFilters(next: ActiveFilters) {
    const safeChanged = next.safeSearch !== filters.safeSearch;
    setFilters(next);
    setCurrentPage(1);
    setPageCursors([undefined]);
    writeStoredSafeSearch(next.safeSearch);
    writeStoredDiscoverFilters({
      orientation: next.orientation,
      commercial: next.commercial,
      provider: next.provider
    });
    if (user && safeChanged) {
      void apiFetch("/api/v1/me/settings", {
        method: "PATCH",
        body: JSON.stringify({ safeSearch: next.safeSearch })
      });
    }
  }

  function updateQuery(next: string) {
    setQuery(next);
    setCurrentPage(1);
    setPageCursors([undefined]);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      const trimmed = next.trim();
      if (trimmed) {
        url.searchParams.set("q", trimmed);
      } else {
        url.searchParams.delete("q");
      }
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    }
  }

  const isDefaultInitialState =
    Boolean(initialFeed) &&
    query === initialQuery &&
    currentPage === 1 &&
    !filters.orientation &&
    !filters.commercial &&
    !filters.provider &&
    filters.safeSearch;

  const activeCursor = pageCursors[currentPage - 1];
  const queryKey = ["feed", query, filters, currentPage, activeCursor];
  const {
    data,
    isLoading,
    isFetching,
    isPlaceholderData,
    isError,
    refetch
  } = useQuery({
    queryKey,
    initialData: isDefaultInitialState ? initialFeed ?? undefined : undefined,
    initialDataUpdatedAt: isDefaultInitialState ? initialFetchedAt : undefined,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const effectiveQ = query.trim();
      if (effectiveQ || filters.orientation || filters.commercial || filters.provider || !filters.safeSearch) {
        return client.search({
          q: effectiveQ || "nature",
          cursor: activeCursor,
          limit: 24,
          orientation: filters.orientation || undefined,
          commercial: filters.commercial || undefined,
          providers: filters.provider ? [filters.provider] : undefined,
          safeSearch: filters.safeSearch
        });
      }
      return client.discover(activeCursor, 24);
    }
  });

  useEffect(() => {
    if (!data || isPlaceholderData) return;
    if (data.hasMore && data.nextCursor) {
      setPageCursors((prev) => {
        if (prev[currentPage] === data.nextCursor) return prev;
        const next = prev.slice(0, currentPage);
        next[currentPage] = data.nextCursor ?? undefined;
        return next;
      });
    }
  }, [data, currentPage, isPlaceholderData]);

  const items = useMemo(() => {
    const list: ImageAsset[] = [];
    const seen = new Set<string>();
    const seenTitleAuthor = new Set<string>();
    for (const item of data?.items ?? []) {
      if (seen.has(item.id)) continue;
      const title = (item.title || "").trim().toLowerCase();
      const author = (item.authorName || "").trim().toLowerCase();
      const taKey = title && title !== "untitled" ? `${title}::${author}` : "";
      if (taKey && seenTitleAuthor.has(taKey)) continue;
      seen.add(item.id);
      if (taKey) seenTitleAuthor.add(taKey);
      list.push(item);
    }
    return list;
  }, [data]);

  const hasPartial = Boolean(data?.partial);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || !data || isPlaceholderData || currentPage !== 1) return;
    const signature = JSON.stringify({ q: trimmed, filters });
    if (lastRecordedSearch.current === signature) return;
    lastRecordedSearch.current = signature;
    void recordSearch(trimmed, { ...filters }, data.items.length);
  }, [query, filters, data, isPlaceholderData, currentPage, recordSearch]);

  const handlePageChange = useCallback((nextPage: number) => {
    if (nextPage < 1) return;
    setSelectedIdx(null);
    setCurrentPage(nextPage);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, []);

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
    <AppShell initialQuery={query} onSearchSubmit={(q) => updateQuery(q)}>
      <h1 className="sr-only">{tSeo("title")}</h1>
      <div className="flex items-center gap-2 overflow-x-auto pb-2">
        {CATEGORIES.map((cat) => {
          const active = (query === "" && cat.id === "") || query.toLowerCase() === cat.id;
          return (
            <button
              key={cat.id || "all"}
              type="button"
              onClick={() => updateQuery(cat.id)}
              className="shrink-0 rounded-full px-4 py-1.5 text-xs font-medium transition-transform duration-150 hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.97]"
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
        onFiltersChange={updateFilters}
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

      {isLoading && !data ? (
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
        <div className={`transition-opacity duration-150 ${isFetching && isPlaceholderData ? "opacity-60" : "opacity-100"}`}>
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
          <Pagination
            currentPage={currentPage}
            knownPages={pageCursors.length}
            hasMore={Boolean(data?.hasMore && data?.nextCursor)}
            isFetching={isFetching}
            error={isError}
            onPageChange={handlePageChange}
            onRetry={() => void refetch()}
          />
        </div>
      )}

      {activeAsset && (
        <ImageViewerModal
          asset={activeAsset}
          hasPrev={selectedIdx !== null && selectedIdx > 0}
          hasNext={selectedIdx !== null && selectedIdx < items.length - 1}
          liked={likedIds.has(activeAsset.id)}
          saved={savedIds.has(activeAsset.id)}
          onClose={handleCloseModal}
          onPrev={() => setSelectedIdx((i) => (i !== null && i > 0 ? i - 1 : i))}
          onNext={() => setSelectedIdx((i) => (i !== null && i < items.length - 1 ? i + 1 : i))}
          onToggleLike={handleToggleLike}
          onToggleSave={handleToggleSave}
          onOpenCollectionPicker={(asset) => setPickerAsset(asset)}
          onRecordDownload={(asset) => void recordDownload(asset)}
        />
      )}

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
