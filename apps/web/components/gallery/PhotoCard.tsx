"use client";

import { memo } from "react";
import type { GalleryMode, ImageAsset } from "@framebase/shared-types";
import { ProgressiveImage } from "@/components/progressive-image/ProgressiveImage";

export interface PhotoCardLabels {
  untitled: string;
  unknownLicense: string;
  imageUnavailable: string;
  source: string;
  like: string;
  save: string;
  download: string;
}

interface PhotoCardProps {
  asset: ImageAsset;
  mode: GalleryMode;
  labels: PhotoCardLabels;
  aspectRatioOverride?: number;
  eager?: boolean;
  fetchPriority?: "high" | "low" | "auto";
  liked: boolean;
  saved: boolean;
  onOpen: (asset: ImageAsset) => void;
  onToggleLike: (asset: ImageAsset) => void;
  onToggleSave: (asset: ImageAsset) => void;
  onDownload?: (asset: ImageAsset) => void;
}

export const PhotoCard = memo(function PhotoCard({
  asset,
  mode,
  labels,
  aspectRatioOverride,
  eager = false,
  fetchPriority = "auto",
  liked,
  saved,
  onOpen,
  onToggleLike,
  onToggleSave,
  onDownload
}: PhotoCardProps) {
  const title = asset.title || asset.altText || labels.untitled;
  const author = asset.authorName || asset.originalSource;
  const aspect = mode === "grid" ? 1 : (aspectRatioOverride ?? asset.aspectRatio);

  return (
    <article
      className={`group relative overflow-hidden rounded-2xl border transition-shadow duration-150 hover:border-[var(--fb-outline)] hover:shadow-lg ${
        eager ? "" : "fb-card-visibility"
      }`}
      style={{
        backgroundColor: "var(--fb-surface)",
        borderColor: "var(--fb-elevated-surface)"
      }}
    >
      <button
        type="button"
        onClick={() => onOpen(asset)}
        className="relative block w-full overflow-hidden text-left focus:outline-none focus-visible:ring-2"
      >
        <ProgressiveImage
          src={asset.thumbnailUrl || asset.previewUrl}
          alt={asset.altText || title}
          aspectRatio={aspect}
          width={asset.width}
          height={asset.height}
          eager={eager}
          fetchPriority={fetchPriority}
          unavailableLabel={labels.imageUnavailable}
          imgClassName="transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/25 opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
      </button>

      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between p-2.5 opacity-0 transition-opacity duration-200 group-focus-within:opacity-100 group-hover:opacity-100 sm:pointer-events-auto">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleLike(asset);
          }}
          aria-label={labels.like}
          className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full transition-transform duration-150 hover:scale-110 active:scale-95"
          style={{
            backgroundColor: liked ? "var(--fb-primary)" : "rgba(16, 17, 16, 0.78)",
            color: liked ? "var(--fb-on-primary)" : "#FFFFFF"
          }}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-4 w-4"
            fill={liked ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <use href="#fb-icon-heart" />
          </svg>
        </button>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave(asset);
            }}
            aria-label={labels.save}
            className="flex h-8 w-8 items-center justify-center rounded-full transition-transform duration-150 hover:scale-110 active:scale-95"
            style={{
              backgroundColor: saved ? "var(--fb-primary)" : "rgba(16, 17, 16, 0.78)",
              color: saved ? "var(--fb-on-primary)" : "#FFFFFF"
            }}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill={saved ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <use href="#fb-icon-bookmark" />
            </svg>
          </button>

          <a
            href={asset.originalUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              e.stopPropagation();
              onDownload?.(asset);
            }}
            aria-label={labels.download}
            className="flex h-8 w-8 items-center justify-center rounded-full transition-transform duration-150 hover:scale-110 hover:bg-black/90 active:scale-95"
            style={{
              backgroundColor: "rgba(16, 17, 16, 0.78)",
              color: "#FFFFFF"
            }}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <use href="#fb-icon-download" />
            </svg>
          </a>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 px-3 py-2.5">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium">{title}</p>
          <p className="truncate text-[11px]" style={{ color: "var(--fb-text-secondary)" }}>
            {author} · {asset.license?.name || labels.unknownLicense}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1 sm:hidden">
          <button
            type="button"
            onClick={() => onToggleSave(asset)}
            aria-label={labels.save}
            className="flex h-7 w-7 items-center justify-center rounded-lg"
            style={{
              backgroundColor: "var(--fb-surface-container)",
              color: saved ? "var(--fb-primary)" : "var(--fb-text-secondary)"
            }}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5"
              fill={saved ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <use href="#fb-icon-bookmark" />
            </svg>
          </button>
          <a
            href={asset.sourcePageUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={labels.source}
            className="flex h-7 w-7 items-center justify-center rounded-lg"
            style={{
              backgroundColor: "var(--fb-surface-container)",
              color: "var(--fb-text-secondary)"
            }}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <use href="#fb-icon-external" />
            </svg>
          </a>
        </div>
      </div>
    </article>
  );
});
