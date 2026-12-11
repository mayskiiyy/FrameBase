"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Clock, Download, Eye, ImageOff, Search, Trash2 } from "lucide-react";
import type { HistoryResponse, ImageAsset } from "@framebase/shared-types";
import { AppShell } from "@/components/navigation/AppShell";
import { AuthGate } from "@/components/auth/AuthGate";
import { ImageViewerModal } from "@/components/image-viewer/ImageViewerModal";
import { CollectionPickerModal } from "@/components/library/CollectionPickerModal";
import {
  usePersonalLibrary
} from "@/components/library/usePersonalLibrary";
import { writeStoredSaveHistory } from "@/components/preferences/preferences";
import { useAuth } from "@/components/auth/AuthProvider";

function HistoryThumb({
  src,
  fallbackSrc,
  alt,
  className
}: {
  src?: string;
  fallbackSrc?: string;
  alt: string;
  className: string;
}) {
  const [currentSrc, setCurrentSrc] = useState(src || fallbackSrc || "");
  const [failed, setFailed] = useState(!(src || fallbackSrc));

  if (failed || !currentSrc) {
    return (
      <div
        className={`flex items-center justify-center ${className}`}
        style={{ backgroundColor: "var(--fb-surface-container)", color: "var(--fb-text-secondary)" }}
      >
        <ImageOff className="h-5 w-5 opacity-50" />
      </div>
    );
  }

  return (
    <img
      src={currentSrc}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => {
        if (fallbackSrc && currentSrc !== fallbackSrc) {
          setCurrentSrc(fallbackSrc);
        } else {
          setFailed(true);
        }
      }}
      className={className}
    />
  );
}

export default function HistoryPage() {
  const locale = useLocale();
  const t = useTranslations("history");
  const tCommon = useTranslations("common");
  const { user, loading: authLoading, apiFetch } = useAuth();
  const {
    likedIds,
    savedIds,
    collections,
    toggleLike,
    toggleSave,
    createCollection,
    addToCollection,
    recordDownload
  } = usePersonalLibrary();

  const [tab, setTab] = useState<"searches" | "views" | "downloads">("searches");
  const [history, setHistory] = useState<HistoryResponse>({
    saveHistory: true,
    searches: [],
    views: [],
    downloads: []
  });
  const [loading, setLoading] = useState(true);
  const [selectedAsset, setSelectedAsset] = useState<ImageAsset | null>(null);
  const [pickerAsset, setPickerAsset] = useState<ImageAsset | null>(null);

  const loadHistory = useCallback(async () => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch("/api/v1/me/history");
      if (res.ok) {
        const data = (await res.json()) as HistoryResponse;
        setHistory(data);
        writeStoredSaveHistory(data.saveHistory);
      }
    } finally {
      setLoading(false);
    }
  }, [user, authLoading, apiFetch]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  async function toggleSaveHistory(nextValue: boolean) {
    if (!user) return;
    const prevValue = history.saveHistory;
    setHistory((prev) => ({ ...prev, saveHistory: nextValue }));
    writeStoredSaveHistory(nextValue);
    const res = await apiFetch("/api/v1/me/settings", {
      method: "PATCH",
      body: JSON.stringify({ saveHistory: nextValue })
    });
    if (!res.ok) {
      setHistory((prev) => ({ ...prev, saveHistory: prevValue }));
      writeStoredSaveHistory(prevValue);
    }
  }

  async function deleteSearchEntry(id: string) {
    if (!user) return;
    const res = await apiFetch(`/api/v1/me/history/search/${encodeURIComponent(id)}`, {
      method: "DELETE"
    });
    if (res.ok) {
      setHistory((prev) => ({
        ...prev,
        searches: prev.searches.filter((s) => s.id !== id)
      }));
    }
  }

  async function clearHistory(kind: "all" | "search" | "view" | "download") {
    if (!user) return;
    const res = await apiFetch(`/api/v1/me/history?type=${kind}`, { method: "DELETE" });
    if (res.ok) {
      await loadHistory();
    }
  }

  return (
    <AppShell>
      <AuthGate>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t("title")}</h1>
          <p className="text-xs" style={{ color: "var(--fb-text-secondary)" }}>
            {t("subtitle")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--fb-surface-container)]"
            style={{
              backgroundColor: "var(--fb-surface)",
              borderColor: "var(--fb-elevated-surface)"
            }}
          >
            <input
              type="checkbox"
              checked={history.saveHistory}
              onChange={(e) => void toggleSaveHistory(e.target.checked)}
            />
            <span>{t("saveHistory")}</span>
          </label>

          <button
            type="button"
            onClick={() => void clearHistory("all")}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--fb-surface-container)]"
            style={{
              backgroundColor: "var(--fb-surface)",
              borderColor: "var(--fb-elevated-surface)",
              color: "var(--fb-error)"
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{t("clearAll")}</span>
          </button>
        </div>
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          {(
            [
              { id: "searches", label: t("tabSearches", { count: history.searches.length }), Icon: Search },
              { id: "views", label: t("tabViews", { count: history.views.length }), Icon: Eye },
              { id: "downloads", label: t("tabDownloads", { count: history.downloads.length }), Icon: Download }
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className="inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium transition-all duration-150 hover:brightness-110"
              style={{
                backgroundColor:
                  tab === id ? "var(--fb-primary)" : "var(--fb-surface-container)",
                color: tab === id ? "var(--fb-on-primary)" : "var(--fb-text-primary)"
              }}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() =>
            void clearHistory(
              tab === "searches" ? "search" : tab === "views" ? "view" : "download"
            )
          }
          className="text-xs font-medium hover:underline"
          style={{ color: "var(--fb-text-secondary)" }}
        >
          {t("clearTab", {
            tab:
              tab === "searches"
                ? t("tabNameSearches")
                : tab === "views"
                  ? t("tabNameViews")
                  : t("tabNameDownloads")
          })}
        </button>
      </div>

      {loading ? (
        <div
          className="h-48 animate-pulse rounded-3xl"
          style={{ backgroundColor: "var(--fb-surface-container)" }}
        />
      ) : tab === "searches" ? (
        history.searches.length === 0 ? (
          <div
            className="rounded-3xl border p-10 text-center text-xs"
            style={{
              backgroundColor: "var(--fb-surface-container)",
              borderColor: "var(--fb-elevated-surface)",
              color: "var(--fb-text-secondary)"
            }}
          >
            <Clock className="mx-auto mb-2 h-6 w-6 opacity-60" />
            <p>{t("emptySearches")}</p>
          </div>
        ) : (
          <div className="space-y-2">
            {history.searches.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs"
                style={{
                  backgroundColor: "var(--fb-surface)",
                  borderColor: "var(--fb-elevated-surface)"
                }}
              >
                <Link
                  href={`/${locale}/search?q=${encodeURIComponent(entry.query)}`}
                  className="flex min-w-0 flex-1 items-center gap-3 hover:underline"
                >
                  <Search className="h-4 w-4 shrink-0" style={{ color: "var(--fb-primary)" }} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{entry.query}</p>
                    <p style={{ color: "var(--fb-text-secondary)" }}>
                      {t("resultsCount", { count: entry.resultCount })} · {entry.createdAt.slice(0, 16).replace("T", " ")}
                    </p>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => void deleteSearchEntry(entry.id)}
                  aria-label={t("deleteSearchEntry")}
                  className="rounded-lg p-1.5 opacity-70 hover:opacity-100"
                  style={{ color: "var(--fb-error)" }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )
      ) : tab === "views" ? (
        history.views.length === 0 ? (
          <div
            className="rounded-3xl border p-10 text-center text-xs"
            style={{
              backgroundColor: "var(--fb-surface-container)",
              borderColor: "var(--fb-elevated-surface)",
              color: "var(--fb-text-secondary)"
            }}
          >
            {t("emptyViews")}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {history.views.map((entry) => {
              const title = entry.asset.title || entry.asset.altText || tCommon("untitled");
              return (
                <button
                  key={entry.assetId}
                  type="button"
                  onClick={() => setSelectedAsset(entry.asset)}
                  className="overflow-hidden rounded-2xl border text-left transition-transform duration-150 hover:-translate-y-0.5"
                  style={{
                    backgroundColor: "var(--fb-surface)",
                    borderColor: "var(--fb-elevated-surface)"
                  }}
                >
                  <HistoryThumb
                    src={entry.asset.previewUrl}
                    fallbackSrc={entry.asset.thumbnailUrl}
                    alt={title}
                    className="aspect-[4/3] w-full object-cover"
                  />
                  <div className="p-3 text-xs">
                    <p className="truncate font-medium">{title}</p>
                    <p className="mt-0.5 truncate text-[11px]" style={{ color: "var(--fb-text-secondary)" }}>
                      {t("viewedAt", { date: entry.viewedAt.slice(0, 16).replace("T", " ") })}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )
      ) : history.downloads.length === 0 ? (
        <div
          className="rounded-3xl border p-10 text-center text-xs"
          style={{
            backgroundColor: "var(--fb-surface-container)",
            borderColor: "var(--fb-elevated-surface)",
            color: "var(--fb-text-secondary)"
          }}
        >
          {t("emptyDownloads")}
        </div>
      ) : (
        <div className="space-y-2">
          {history.downloads.map((entry) => {
            const title = entry.asset.title || entry.asset.altText || tCommon("untitled");
            return (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-3 rounded-2xl border p-3 text-xs"
                style={{
                  backgroundColor: "var(--fb-surface)",
                  borderColor: "var(--fb-elevated-surface)"
                }}
              >
                <button
                  type="button"
                  onClick={() => setSelectedAsset(entry.asset)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <HistoryThumb
                    src={entry.asset.thumbnailUrl}
                    fallbackSrc={entry.asset.previewUrl}
                    alt={title}
                    className="h-12 w-12 shrink-0 rounded-xl object-cover"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{title}</p>
                    <p style={{ color: "var(--fb-text-secondary)" }}>
                      {entry.asset.originalSource} · {entry.format ? entry.format.toUpperCase() : t("original")} ·{" "}
                      {entry.createdAt.slice(0, 16).replace("T", " ")}
                    </p>
                  </div>
                </button>
                <a
                  href={entry.asset.originalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-xl border px-3 py-1.5 font-medium transition-colors hover:bg-[var(--fb-surface-container)]"
                  style={{ borderColor: "var(--fb-elevated-surface)" }}
                >
                  {t("openFile")}
                </a>
              </div>
            );
          })}
        </div>
      )}

      <ImageViewerModal
        asset={selectedAsset}
        hasPrev={false}
        hasNext={false}
        liked={selectedAsset ? likedIds.has(selectedAsset.id) : false}
        saved={selectedAsset ? savedIds.has(selectedAsset.id) : false}
        onClose={() => setSelectedAsset(null)}
        onPrev={() => {}}
        onNext={() => {}}
        onToggleLike={(asset) => void toggleLike(asset)}
        onToggleSave={(asset) => void toggleSave(asset)}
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
      </AuthGate>
    </AppShell>
  );
}
