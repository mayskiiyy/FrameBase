"use client";

import { useEffect, useState } from "react";
import { Bookmark, Trash2 } from "lucide-react";
import type { ImageAsset } from "@framebase/shared-types";
import { AppShell } from "@/components/navigation/AppShell";
import { GalleryView } from "@/components/gallery/GalleryView";
import { ImageViewerModal } from "@/components/image-viewer/ImageViewerModal";

export default function FavoritesPage() {
  const [items, setItems] = useState<ImageAsset[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("fb-guest-favorites");
      if (raw) {
        setItems(JSON.parse(raw) as ImageAsset[]);
      }
    } catch {
      setItems([]);
    }
  }, []);

  function removeFavorite(asset: ImageAsset) {
    setItems((prev) => {
      const next = prev.filter((item) => item.id !== asset.id);
      localStorage.setItem("fb-guest-favorites", JSON.stringify(next));
      return next;
    });
  }

  function exportJSON() {
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "framebase-favorites.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  const activeAsset = selectedIdx !== null ? items[selectedIdx] ?? null : null;

  return (
    <AppShell>
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Favorites</h1>
          <p className="text-xs" style={{ color: "var(--fb-text-secondary)" }}>
            Personal visual library ({items.length})
          </p>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={exportJSON}
            className="rounded-xl border px-3.5 py-2 text-xs font-medium"
            style={{
              backgroundColor: "var(--fb-surface)",
              borderColor: "var(--fb-elevated-surface)"
            }}
          >
            Export JSON
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div
          className="rounded-3xl border p-10 text-center"
          style={{
            backgroundColor: "var(--fb-surface-container)",
            borderColor: "var(--fb-elevated-surface)"
          }}
        >
          <Bookmark className="mx-auto mb-3 h-7 w-7" style={{ color: "var(--fb-primary)" }} />
          <p className="text-sm font-medium">No saved frames yet</p>
          <p className="mt-1 text-xs" style={{ color: "var(--fb-text-secondary)" }}>
            Bookmark photos from Discover or Search to build your library.
          </p>
        </div>
      ) : (
        <GalleryView
          items={items}
          mode="masonry"
          likedIds={new Set()}
          savedIds={new Set(items.map((i) => i.id))}
          onOpen={(asset) => setSelectedIdx(items.findIndex((i) => i.id === asset.id))}
          onToggleLike={() => {}}
          onToggleSave={removeFavorite}
        />
      )}

      {items.length > 0 && (
        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={() => {
              localStorage.removeItem("fb-guest-favorites");
              setItems([]);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs"
            style={{ color: "var(--fb-error)" }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear local list</span>
          </button>
        </div>
      )}

      <ImageViewerModal
        asset={activeAsset}
        hasPrev={selectedIdx !== null && selectedIdx > 0}
        hasNext={selectedIdx !== null && selectedIdx < items.length - 1}
        liked={false}
        saved={true}
        onClose={() => setSelectedIdx(null)}
        onPrev={() => setSelectedIdx((i) => (i !== null && i > 0 ? i - 1 : i))}
        onNext={() => setSelectedIdx((i) => (i !== null && i < items.length - 1 ? i + 1 : i))}
        onToggleLike={() => {}}
        onToggleSave={removeFavorite}
      />
    </AppShell>
  );
}
