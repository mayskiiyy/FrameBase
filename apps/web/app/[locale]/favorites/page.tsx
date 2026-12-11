"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Bookmark, Download, FolderPlus, LayoutGrid, Rows3, Sparkles, Trash2 } from "lucide-react";
import type { GalleryMode, ImageAsset } from "@framebase/shared-types";
import { AppShell } from "@/components/navigation/AppShell";
import { AuthGate } from "@/components/auth/AuthGate";
import { GalleryView } from "@/components/gallery/GalleryView";
import { ImageViewerModal } from "@/components/image-viewer/ImageViewerModal";
import { CollectionPickerModal } from "@/components/library/CollectionPickerModal";
import { usePersonalLibrary } from "@/components/library/usePersonalLibrary";
import {
  readStoredGalleryMode,
  writeStoredGalleryMode
} from "@/components/preferences/preferences";
import { useAuth } from "@/components/auth/AuthProvider";

export default function FavoritesPage() {
  const t = useTranslations("favorites");
  const tGallery = useTranslations("gallery");
  const tCommon = useTranslations("common");
  const {
    user,
    loading,
    favorites,
    likedIds,
    savedIds,
    collections,
    guestFavCount,
    toggleLike,
    toggleSave,
    syncGuestFavorites,
    createCollection,
    addToCollection,
    recordView,
    recordDownload
  } = usePersonalLibrary();

  const { apiFetch } = useAuth();
  const [mode, setMode] = useState<GalleryMode>("masonry");
  const [filterText, setFilterText] = useState("");
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [pickerAsset, setPickerAsset] = useState<ImageAsset | null>(null);
  const [syncNotice, setSyncNotice] = useState("");

  useEffect(() => {
    setMode(readStoredGalleryMode());
  }, []);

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

  const filtered = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return favorites;
    return favorites.filter((item) => {
      const hay = `${item.title || ""} ${item.altText || ""} ${item.authorName || ""} ${item.provider} ${item.tags.join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }, [favorites, filterText]);

  function exportJSON() {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "framebase-favorites.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportGuest() {
    const count = await syncGuestFavorites();
    setSyncNotice(t("importedNotice", { count }));
  }

  const activeAsset = selectedIdx !== null ? filtered[selectedIdx] ?? null : null;

  return (
    <AppShell>
      <AuthGate>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t("title")}</h1>
          <p className="text-xs" style={{ color: "var(--fb-text-secondary)" }}>
            {t("subtitle", { count: favorites.length })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder={t("filterPlaceholder")}
            className="rounded-xl border px-3 py-1.5 text-xs outline-none transition-colors focus:border-[var(--fb-primary)]"
            style={{
              backgroundColor: "var(--fb-surface)",
              borderColor: "var(--fb-elevated-surface)"
            }}
          />

          <div
            className="inline-flex rounded-xl border p-0.5"
            style={{
              backgroundColor: "var(--fb-surface)",
              borderColor: "var(--fb-elevated-surface)"
            }}
          >
            {(
              [
                { id: "masonry", Icon: LayoutGrid, label: tGallery("masonry") },
                { id: "justified", Icon: Rows3, label: tGallery("justified") },
                { id: "grid", Icon: Sparkles, label: tGallery("grid") }
              ] as const
            ).map(({ id, Icon, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => updateMode(id)}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors duration-150 hover:text-[var(--fb-text-primary)]"
                style={{
                  backgroundColor: mode === id ? "var(--fb-primary-container)" : "transparent",
                  color: mode === id ? "var(--fb-on-primary-container)" : "var(--fb-text-secondary)"
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>

          {favorites.length > 0 && (
            <button
              type="button"
              onClick={exportJSON}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors duration-150 hover:bg-[var(--fb-surface-container)]"
              style={{
                backgroundColor: "var(--fb-surface)",
                borderColor: "var(--fb-elevated-surface)"
              }}
            >
              <Download className="h-3.5 w-3.5" />
              <span>{tCommon("exportJson")}</span>
            </button>
          )}
        </div>
      </div>

      {user && guestFavCount > 0 && (
        <div
          className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs"
          style={{
            backgroundColor: "var(--fb-primary-container)",
            borderColor: "var(--fb-elevated-surface)",
            color: "var(--fb-on-primary-container)"
          }}
        >
          <span>{t("guestNotice", { count: guestFavCount })}</span>
          <button
            type="button"
            onClick={() => void handleImportGuest()}
            className="rounded-xl px-3 py-1.5 font-medium transition-opacity hover:opacity-90"
            style={{ backgroundColor: "var(--fb-primary)", color: "var(--fb-on-primary)" }}
          >
            {t("importToAccount")}
          </button>
        </div>
      )}

      {syncNotice && (
        <div
          className="mb-4 rounded-2xl px-4 py-2.5 text-xs"
          style={{
            backgroundColor: "var(--fb-surface-container)",
            color: "var(--fb-text-primary)"
          }}
        >
          {syncNotice}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="aspect-[4/5] animate-pulse rounded-2xl"
              style={{ backgroundColor: "var(--fb-surface-container)" }}
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div
          className="rounded-3xl border p-10 text-center"
          style={{
            backgroundColor: "var(--fb-surface-container)",
            borderColor: "var(--fb-elevated-surface)"
          }}
        >
          <Bookmark className="mx-auto mb-3 h-7 w-7" style={{ color: "var(--fb-primary)" }} />
          <p className="text-sm font-medium">
            {favorites.length === 0 ? t("emptyTitle") : t("emptyFilterTitle")}
          </p>
          <p className="mt-1 text-xs" style={{ color: "var(--fb-text-secondary)" }}>
            {t("emptySubtitle")}
          </p>
        </div>
      ) : (
        <GalleryView
          items={filtered}
          mode={mode}
          likedIds={likedIds}
          savedIds={savedIds}
          onOpen={(asset) => {
            setSelectedIdx(filtered.findIndex((i) => i.id === asset.id));
            void recordView(asset);
          }}
          onToggleLike={(asset) => void toggleLike(asset)}
          onToggleSave={(asset) => void toggleSave(asset)}
        />
      )}

      {!user && favorites.length > 0 && (
        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={() => {
              localStorage.removeItem("fb-guest-favorites");
              window.location.reload();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs"
            style={{ color: "var(--fb-error)" }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{t("clearLocal")}</span>
          </button>
        </div>
      )}

      {activeAsset && (
        <div className="fixed bottom-4 left-4 z-[55] hidden sm:block">
          <button
            type="button"
            onClick={() => setPickerAsset(activeAsset)}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium shadow-lg"
            style={{
              backgroundColor: "var(--fb-surface)",
              borderColor: "var(--fb-elevated-surface)"
            }}
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>{t("addToCollection")}</span>
          </button>
        </div>
      )}

      <ImageViewerModal
        asset={activeAsset}
        hasPrev={selectedIdx !== null && selectedIdx > 0}
        hasNext={selectedIdx !== null && selectedIdx < filtered.length - 1}
        liked={activeAsset ? likedIds.has(activeAsset.id) : false}
        saved={activeAsset ? savedIds.has(activeAsset.id) : false}
        onClose={() => setSelectedIdx(null)}
        onPrev={() => setSelectedIdx((i) => (i !== null && i > 0 ? i - 1 : i))}
        onNext={() => setSelectedIdx((i) => (i !== null && i < filtered.length - 1 ? i + 1 : i))}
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
