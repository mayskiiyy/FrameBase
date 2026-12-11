"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Flag,
  FolderPlus,
  Heart,
  ImageOff,
  QrCode,
  X,
  ZoomIn,
  ZoomOut
} from "lucide-react";
import type { ImageAsset } from "@framebase/shared-types";
import { QRCodeBadge } from "@/components/image-viewer/QRCodeBadge";
import { useAuth } from "@/components/auth/AuthProvider";

function SimilarThumb({ asset, alt }: { asset: ImageAsset; alt: string }) {
  const [src, setSrc] = useState(asset.thumbnailUrl || asset.previewUrl || "");
  const [failed, setFailed] = useState(!(asset.thumbnailUrl || asset.previewUrl));

  useEffect(() => {
    setSrc(asset.thumbnailUrl || asset.previewUrl || "");
    setFailed(!(asset.thumbnailUrl || asset.previewUrl));
  }, [asset]);

  if (failed || !src) {
    return (
      <div
        className="flex h-full w-full items-center justify-center"
        style={{ color: "var(--fb-text-secondary)" }}
      >
        <ImageOff className="h-4 w-4 opacity-45" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className="h-full w-full object-cover transition-transform duration-200 hover:scale-105"
      loading="lazy"
      decoding="async"
      onError={() => {
        if (asset.previewUrl && src !== asset.previewUrl) {
          setSrc(asset.previewUrl);
        } else {
          setFailed(true);
        }
      }}
    />
  );
}

interface ImageViewerModalProps {
  asset: ImageAsset | null;
  hasPrev: boolean;
  hasNext: boolean;
  liked: boolean;
  saved: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleLike: (asset: ImageAsset) => void;
  onToggleSave: (asset: ImageAsset) => void;
  onOpenCollectionPicker?: (asset: ImageAsset) => void;
  onRecordDownload?: (asset: ImageAsset) => void;
}

export function ImageViewerModal({
  asset,
  hasPrev,
  hasNext,
  liked,
  saved,
  onClose,
  onPrev,
  onNext,
  onToggleLike,
  onToggleSave,
  onOpenCollectionPicker,
  onRecordDownload
}: ImageViewerModalProps) {
  const t = useTranslations("viewer");
  const tGallery = useTranslations("gallery");
  const locale = useLocale();
  const { apiFetch } = useAuth();
  const [zoomed, setZoomed] = useState(false);
  const [showQR, setShowQR] = useState(false);
  const [reported, setReported] = useState(false);
  const [copiedType, setCopiedType] = useState<string | null>(null);
  const [similar, setSimilar] = useState<ImageAsset[]>([]);

  useEffect(() => {
    setZoomed(false);
    setShowQR(false);
    setReported(false);
    setCopiedType(null);
    setSimilar([]);
    if (!asset) return;

    const controller = new AbortController();
    fetch(`/api/v1/assets/${encodeURIComponent(asset.id)}/similar`, {
      signal: controller.signal
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { items?: ImageAsset[] } | null) => {
        if (!controller.signal.aborted && data?.items) {
          setSimilar(data.items.slice(0, 6));
        }
      })
      .catch(() => {});
    return () => {
      controller.abort();
    };
  }, [asset]);

  useEffect(() => {
    if (!asset) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && hasPrev) onPrev();
      if (e.key === "ArrowRight" && hasNext) onNext();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [asset, hasPrev, hasNext, onClose, onPrev, onNext]);

  if (!asset) return null;

  const title = asset.title || asset.altText || tGallery("untitled");
  const author = asset.authorName || asset.originalSource;
  const authorHref =
    asset.provider === "native" && asset.authorId
      ? `/${locale}/@${encodeURIComponent(asset.authorId)}`
      : `/${locale}/author/${encodeURIComponent(asset.provider)}/${encodeURIComponent(
          asset.authorId || author
        )}`;
  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/${locale}/image/${encodeURIComponent(asset.id)}`
      : `/${locale}/image/${encodeURIComponent(asset.id)}`;

  async function copyAttr(kind: "plain" | "md" | "html" | "link") {
    if (!asset) return;
    const licUrl = asset.license.url || "";
    let text = `"${title}" by ${author} via ${asset.originalSource} (${asset.license.name})`;
    if (kind === "link") {
      text = shareUrl;
    } else if (kind === "md") {
      text = `"[${title}](${asset.sourcePageUrl})" by ${author} via ${asset.originalSource} ([${asset.license.name}](${licUrl}))`;
    } else if (kind === "html") {
      text = `<a href="${asset.sourcePageUrl}" rel="noopener noreferrer">${title}</a> by ${author} via ${asset.originalSource} (<a href="${licUrl}" rel="license noopener noreferrer">${asset.license.name}</a>)`;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      setTimeout(() => setCopiedType(null), 1800);
    } catch {
      setCopiedType(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-sm sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border lg:flex-row"
        style={{
          backgroundColor: "var(--fb-surface)",
          borderColor: "var(--fb-elevated-surface)"
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="relative flex min-h-[280px] flex-1 items-center justify-center overflow-auto p-4 lg:min-h-[540px]"
          style={{ backgroundColor: "var(--fb-surface-container)" }}
        >
          <img
            src={zoomed ? asset.originalUrl : asset.previewUrl || asset.thumbnailUrl}
            alt={asset.altText || title}
            className={`max-h-[75vh] rounded-xl object-contain transition-transform duration-200 ${
              zoomed ? "scale-125 cursor-zoom-out" : "cursor-zoom-in"
            }`}
            onClick={() => setZoomed((z) => !z)}
          />

          <div className="absolute right-3 top-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setZoomed((z) => !z)}
              aria-label={t("zoom")}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white"
            >
              {zoomed ? <ZoomOut className="h-4 w-4" /> : <ZoomIn className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("close")}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {hasPrev && (
            <button
              type="button"
              onClick={onPrev}
              aria-label={t("previous")}
              className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}
          {hasNext && (
            <button
              type="button"
              onClick={onNext}
              aria-label={t("next")}
              className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          )}
        </div>

        <aside
          className="w-full overflow-y-auto p-5 lg:w-[390px] lg:border-l"
          style={{ borderColor: "var(--fb-elevated-surface)" }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold leading-snug">{title}</h2>
              <p className="mt-1 text-xs" style={{ color: "var(--fb-text-secondary)" }}>
                <Link href={authorHref} onClick={onClose} className="underline-offset-2 hover:underline">
                  {author}
                </Link>{" "}
                · {asset.originalSource}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("close")}
              className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full lg:flex"
              style={{ backgroundColor: "var(--fb-surface-container)" }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onToggleLike(asset)}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium"
              style={{
                backgroundColor: liked ? "var(--fb-primary)" : "var(--fb-surface-container)",
                borderColor: "var(--fb-elevated-surface)",
                color: liked ? "var(--fb-on-primary)" : "var(--fb-text-primary)"
              }}
            >
              <Heart className="h-3.5 w-3.5" fill={liked ? "currentColor" : "none"} />
              <span>{t("like")}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleSave(asset)}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium"
              style={{
                backgroundColor: saved ? "var(--fb-primary)" : "var(--fb-surface-container)",
                borderColor: "var(--fb-elevated-surface)",
                color: saved ? "var(--fb-on-primary)" : "var(--fb-text-primary)"
              }}
            >
              <Bookmark className="h-3.5 w-3.5" fill={saved ? "currentColor" : "none"} />
              <span>{t("save")}</span>
            </button>

            {onOpenCollectionPicker && (
              <button
                type="button"
                onClick={() => onOpenCollectionPicker(asset)}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium"
                style={{
                  backgroundColor: "var(--fb-surface-container)",
                  borderColor: "var(--fb-elevated-surface)"
                }}
              >
                <FolderPlus className="h-3.5 w-3.5" />
                <span>{t("collect")}</span>
              </button>
            )}

            <a
              href={asset.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onRecordDownload?.(asset)}
              className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium"
              style={{
                backgroundColor: "var(--fb-primary)",
                color: "var(--fb-on-primary)"
              }}
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t("download")}</span>
            </a>

            <a
              href={asset.sourcePageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium"
              style={{ borderColor: "var(--fb-elevated-surface)" }}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{t("openSource")}</span>
            </a>

            <button
              type="button"
              onClick={() => setShowQR((v) => !v)}
              aria-label={t("qr")}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium"
              style={{ borderColor: "var(--fb-elevated-surface)" }}
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>{t("qr")}</span>
            </button>

            <button
              type="button"
              disabled={reported}
              onClick={async () => {
                await apiFetch("/api/v1/reports", {
                  method: "POST",
                  body: JSON.stringify({ assetId: asset.id, reason: "user_report" })
                });
                setReported(true);
              }}
              aria-label={t("report")}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium disabled:opacity-60"
              style={{ borderColor: "var(--fb-elevated-surface)" }}
            >
              <Flag className="h-3.5 w-3.5" />
              <span>{reported ? t("reported") : t("report")}</span>
            </button>
          </div>

          {showQR && (
            <div className="mt-4 flex items-center gap-3 rounded-2xl p-3" style={{ backgroundColor: "var(--fb-surface-container)" }}>
              <QRCodeBadge value={shareUrl} />
              <div className="space-y-2 text-xs">
                <p className="font-medium">{t("shareFrame")}</p>
                <button
                  type="button"
                  onClick={() => copyAttr("link")}
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px]"
                  style={{ borderColor: "var(--fb-elevated-surface)" }}
                >
                  {copiedType === "link" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedType === "link" ? t("copied") : t("copyLink")}</span>
                </button>
              </div>
            </div>
          )}

          <div className="mt-5 space-y-4 text-xs">
            <section className="rounded-2xl p-3.5" style={{ backgroundColor: "var(--fb-surface-container)" }}>
              <h3 className="font-semibold">{t("aboutImage")}</h3>
              <p className="mt-1.5 leading-relaxed" style={{ color: "var(--fb-text-secondary)" }}>
                {asset.description || t("noDescription")}
              </p>
            </section>

            <section className="rounded-2xl p-3.5" style={{ backgroundColor: "var(--fb-surface-container)" }}>
              <h3 className="font-semibold">{t("license")}</h3>
              <p className="mt-1 font-medium">{asset.license.name}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(["plain", "md", "html"] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => copyAttr(kind)}
                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium"
                    style={{
                      backgroundColor: "var(--fb-surface)",
                      borderColor: "var(--fb-elevated-surface)"
                    }}
                  >
                    {copiedType === kind ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedType === kind ? t("copied") : `${t("attribution")} (${kind.toUpperCase()})`}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="rounded-2xl p-3.5" style={{ backgroundColor: "var(--fb-surface-container)" }}>
              <h3 className="font-semibold">{t("metadata")}</h3>
              <dl className="mt-2 grid grid-cols-2 gap-y-1.5">
                {asset.width && asset.height && (
                  <>
                    <dt style={{ color: "var(--fb-text-secondary)" }}>{t("dimensions")}</dt>
                    <dd className="text-right font-medium">
                      {asset.width} × {asset.height}
                    </dd>
                  </>
                )}
                {asset.format && (
                  <>
                    <dt style={{ color: "var(--fb-text-secondary)" }}>{t("format")}</dt>
                    <dd className="text-right font-medium uppercase">{asset.format}</dd>
                  </>
                )}
                {asset.publishedAt && (
                  <>
                    <dt style={{ color: "var(--fb-text-secondary)" }}>{t("date")}</dt>
                    <dd className="text-right font-medium">{asset.publishedAt.slice(0, 10)}</dd>
                  </>
                )}
                <dt style={{ color: "var(--fb-text-secondary)" }}>{t("provider")}</dt>
                <dd className="text-right font-medium">{asset.provider}</dd>
              </dl>
            </section>

            {similar.length > 0 && (
              <section>
                <h3 className="mb-2 font-semibold">{t("similar")}</h3>
                <div className="grid grid-cols-3 gap-2">
                  {similar.map((sim) => (
                    <Link
                      key={sim.id}
                      href={`/${locale}/image/${encodeURIComponent(sim.id)}`}
                      onClick={onClose}
                      className="block aspect-square overflow-hidden rounded-xl"
                      style={{ backgroundColor: "var(--fb-surface-container)" }}
                    >
                      <SimilarThumb asset={sim} alt={sim.title || t("similarAlt")} />
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
