"use client";

import { useEffect, useMemo, useState } from "react";
import type { GalleryMode, ImageAsset } from "@framebase/shared-types";
import { PhotoCard } from "./PhotoCard";

function useMasonryColumns() {
  const [cols, setCols] = useState(4);

  useEffect(() => {
    function update() {
      const w = window.innerWidth;
      if (w >= 1440) setCols(5);
      else if (w >= 1024) setCols(4);
      else if (w >= 640) setCols(3);
      else setCols(2);
    }
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  return cols;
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
  const masonryCols = useMasonryColumns();

  const columnBuckets = useMemo(() => {
    const buckets: Array<Array<{ asset: ImageAsset; idx: number }>> = Array.from(
      { length: masonryCols },
      () => []
    );
    items.forEach((asset, idx) => {
      buckets[idx % masonryCols]?.push({ asset, idx });
    });
    return buckets;
  }, [items, masonryCols]);

  if (mode === "masonry") {
    return (
      <div
        className="grid items-start gap-3 sm:gap-4"
        style={{ gridTemplateColumns: `repeat(${masonryCols}, minmax(0, 1fr))` }}
      >
        {columnBuckets.map((col, colIdx) => (
          <div key={colIdx} className="flex min-w-0 flex-col gap-3 sm:gap-4">
            {col.map(({ asset, idx }) => (
              <PhotoCard
                key={asset.id}
                asset={asset}
                mode={mode}
                priority={idx < 12}
                liked={likedIds.has(asset.id)}
                saved={savedIds.has(asset.id)}
                onOpen={onOpen}
                onToggleLike={onToggleLike}
                onToggleSave={onToggleSave}
                onDownload={onDownload}
              />
            ))}
          </div>
        ))}
      </div>
    );
  }

  if (mode === "justified") {
    return (
      <div className="flex flex-wrap gap-3 sm:gap-4">
        {items.map((asset, idx) => {
          const ratio = asset.aspectRatio && asset.aspectRatio > 0.3 && asset.aspectRatio < 3.5 ? asset.aspectRatio : 1.33;
          const basis = Math.round(240 * ratio);
          return (
            <div
              key={asset.id}
              style={{
                flexGrow: ratio,
                flexBasis: `${basis}px`,
                maxWidth: "460px"
              }}
            >
              <PhotoCard
                asset={asset}
                mode={mode}
                priority={idx < 12}
                liked={likedIds.has(asset.id)}
                saved={savedIds.has(asset.id)}
                onOpen={onOpen}
                onToggleLike={onToggleLike}
                onToggleSave={onToggleSave}
              />
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
      {items.map((asset, idx) => (
        <PhotoCard
          key={asset.id}
          asset={asset}
          mode={mode}
          priority={idx < 12}
          liked={likedIds.has(asset.id)}
          saved={savedIds.has(asset.id)}
          onOpen={onOpen}
          onToggleLike={onToggleLike}
          onToggleSave={onToggleSave}
        />
      ))}
    </div>
  );
}

export function GallerySkeleton({ count = 12 }: { count?: number }) {
  const ratios = ["aspect-[4/5]", "aspect-[4/3]", "aspect-[3/4]", "aspect-square"];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className={`animate-pulse rounded-2xl ${ratios[idx % ratios.length]}`}
          style={{ backgroundColor: "var(--fb-surface-container)" }}
        />
      ))}
    </div>
  );
}
