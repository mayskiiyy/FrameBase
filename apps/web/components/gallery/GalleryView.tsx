"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { GalleryMode, ImageAsset } from "@framebase/shared-types";
import { PhotoCard, type PhotoCardLabels } from "./PhotoCard";

function safeCardRatio(asset: ImageAsset): number {
  const r = asset.aspectRatio;
  if (r && r > 0.35 && r < 3.2) return r;
  return 4 / 3;
}

function useContainerWidth(enabled: boolean) {
  const [width, setWidth] = useState(1200);
  const observerRef = useRef<ResizeObserver | null>(null);

  const ref = useCallback(
    (node: HTMLDivElement | null) => {
      if (observerRef.current) {
        observerRef.current.disconnect();
        observerRef.current = null;
      }
      if (!node || !enabled) return;
      const observer = new ResizeObserver((entries) => {
        const w = entries[0]?.contentRect.width;
        if (w && w > 0) setWidth(w);
      });
      observer.observe(node);
      observerRef.current = observer;
    },
    [enabled]
  );

  useEffect(() => {
    return () => {
      observerRef.current?.disconnect();
    };
  }, []);

  return { ref, width };
}

interface JustifiedRow {
  fill: boolean;
  items: Array<{ asset: ImageAsset; idx: number; ratio: number; width: number }>;
}

function buildJustifiedRows(items: ImageAsset[], containerWidth: number): JustifiedRow[] {
  const isCompact = containerWidth < 640;
  const gap = isCompact ? 12 : 16;
  const targetHeight = isCompact ? 165 : 230;
  const minHeight = isCompact ? 130 : 165;
  const maxHeight = isCompact ? 220 : 300;
  const rows: JustifiedRow[] = [];

  let current: Array<{ asset: ImageAsset; idx: number; ratio: number }> = [];
  let ratioSum = 0;

  for (let idx = 0; idx < items.length; idx++) {
    const asset = items[idx]!;
    const ratio = safeCardRatio(asset);
    current.push({ asset, idx, ratio });
    ratioSum += ratio;

    const totalGap = Math.max(0, current.length - 1) * gap;
    const estWidth = ratioSum * targetHeight + totalGap;

    if (estWidth >= containerWidth && current.length >= 2) {
      const rowHeight = Math.max(
        minHeight,
        Math.min(maxHeight, (containerWidth - totalGap) / ratioSum)
      );
      rows.push({
        fill: true,
        items: current.map((entry) => ({
          ...entry,
          width: Math.round(rowHeight * entry.ratio)
        }))
      });
      current = [];
      ratioSum = 0;
    }
  }

  if (current.length > 0) {
    const totalGap = Math.max(0, current.length - 1) * gap;
    const fillRatio = (ratioSum * targetHeight + totalGap) / containerWidth;
    const shouldFill = fillRatio >= 0.72;
    const rowHeight = shouldFill
      ? Math.max(minHeight, Math.min(maxHeight, (containerWidth - totalGap) / ratioSum))
      : targetHeight;
    rows.push({
      fill: shouldFill,
      items: current.map((entry) => ({
        ...entry,
        width: Math.round(rowHeight * entry.ratio)
      }))
    });
  }

  return rows;
}

interface GalleryViewProps {
  items: ImageAsset[];
  mode: GalleryMode;
  likedIds: Set<string>;
  savedIds: Set<string>;
  onOpen: (asset: ImageAsset) => void;
  onToggleLike: (asset: ImageAsset) => void;
  onToggleSave: (asset: ImageAsset) => void;
  onDownload?: (asset: ImageAsset) => void;
}

function CardIconSprite() {
  return (
    <svg aria-hidden="true" className="hidden" width="0" height="0">
      <defs>
        <symbol id="fb-icon-heart" viewBox="0 0 24 24">
          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
        </symbol>
        <symbol id="fb-icon-bookmark" viewBox="0 0 24 24">
          <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
        </symbol>
        <symbol id="fb-icon-download" viewBox="0 0 24 24">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" x2="12" y1="15" y2="3" />
        </symbol>
        <symbol id="fb-icon-external" viewBox="0 0 24 24">
          <path d="M15 3h6v6" />
          <path d="M10 14 21 3" />
          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
        </symbol>
      </defs>
    </svg>
  );
}

export function GalleryView({
  items,
  mode,
  likedIds,
  savedIds,
  onOpen,
  onToggleLike,
  onToggleSave,
  onDownload
}: GalleryViewProps) {
  const tGallery = useTranslations("gallery");
  const tViewer = useTranslations("viewer");
  const { ref: justifiedRef, width: justifiedWidth } = useContainerWidth(mode === "justified");

  const labels = useMemo<PhotoCardLabels>(
    () => ({
      untitled: tGallery("untitled"),
      unknownLicense: tGallery("unknownLicense"),
      imageUnavailable: tGallery("imageUnavailable"),
      source: tGallery("source"),
      like: tViewer("like"),
      save: tViewer("save"),
      download: tViewer("download")
    }),
    [tGallery, tViewer]
  );

  const justifiedRows = useMemo(() => {
    if (mode !== "justified") return [];
    return buildJustifiedRows(items, justifiedWidth);
  }, [items, mode, justifiedWidth]);

  if (mode === "masonry") {
    const secondColTop = items.length > 1 ? Math.ceil(items.length / 2) : -1;
    return (
      <>
        <CardIconSprite />
        <div className="fb-masonry">
          {items.map((asset, idx) => (
            <div key={asset.id} className="fb-masonry-item">
              <PhotoCard
                asset={asset}
                mode={mode}
                labels={labels}
                aspectRatioOverride={safeCardRatio(asset)}
                eager={idx === 0 || idx === 1 || idx === secondColTop || idx === secondColTop + 1}
                fetchPriority={idx === 0 ? "high" : "auto"}
                liked={likedIds.has(asset.id)}
                saved={savedIds.has(asset.id)}
                onOpen={onOpen}
                onToggleLike={onToggleLike}
                onToggleSave={onToggleSave}
                onDownload={onDownload}
              />
            </div>
          ))}
        </div>
      </>
    );
  }

  if (mode === "justified") {
    return (
      <>
        <CardIconSprite />
        <div ref={justifiedRef} className="flex w-full flex-col gap-3 sm:gap-4">
          {justifiedRows.map((row, rowIdx) => (
            <div key={rowIdx} className="flex w-full items-start gap-3 sm:gap-4">
              {row.items.map(({ asset, idx, ratio, width }) => (
                <div
                  key={asset.id}
                  className="min-w-0"
                  style={
                    row.fill
                      ? { flex: `${ratio} 1 0%` }
                      : { width: `${width}px`, maxWidth: "100%", flexShrink: 0 }
                  }
                >
                  <PhotoCard
                    asset={asset}
                    mode={mode}
                    labels={labels}
                    aspectRatioOverride={ratio}
                    eager={idx < 4}
                    fetchPriority={idx === 0 ? "high" : "auto"}
                    liked={likedIds.has(asset.id)}
                    saved={savedIds.has(asset.id)}
                    onOpen={onOpen}
                    onToggleLike={onToggleLike}
                    onToggleSave={onToggleSave}
                    onDownload={onDownload}
                  />
                </div>
              ))}
            </div>
          ))}
        </div>
      </>
    );
  }

  return (
    <>
      <CardIconSprite />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
        {items.map((asset, idx) => (
          <PhotoCard
            key={asset.id}
            asset={asset}
            mode={mode}
            labels={labels}
            eager={idx < 4}
            fetchPriority={idx === 0 ? "high" : "auto"}
            liked={likedIds.has(asset.id)}
            saved={savedIds.has(asset.id)}
            onOpen={onOpen}
            onToggleLike={onToggleLike}
            onToggleSave={onToggleSave}
            onDownload={onDownload}
          />
        ))}
      </div>
    </>
  );
}

export function GallerySkeleton({ count = 12 }: { count?: number }) {
  const ratios = ["aspect-[4/5]", "aspect-[4/3]", "aspect-[3/4]", "aspect-square"];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className={`rounded-2xl ${ratios[idx % ratios.length]}`}
          style={{ backgroundColor: "var(--fb-surface-container)" }}
        />
      ))}
    </div>
  );
}
