"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { ImageAsset } from "@framebase/shared-types";
import { AppShell } from "@/components/navigation/AppShell";
import { GalleryView } from "@/components/gallery/GalleryView";
import { ImageViewerModal } from "@/components/image-viewer/ImageViewerModal";
import { CollectionPickerModal } from "@/components/library/CollectionPickerModal";
import { usePersonalLibrary } from "@/components/library/usePersonalLibrary";
import { useAuth } from "@/components/auth/AuthProvider";

interface FollowEntry {
  authorId: string;
  provider: string;
  name: string;
}

export default function FollowingPage() {
  const locale = useLocale();
  const t = useTranslations("following");
  const tCommon = useTranslations("common");
  const { user, loading, apiFetch } = useAuth();
  const {
    likedIds,
    savedIds,
    collections,
    toggleLike,
    toggleSave,
    createCollection,
    addToCollection,
    recordView,
    recordDownload
  } = usePersonalLibrary();
  const [authors, setAuthors] = useState<FollowEntry[]>([]);
  const [items, setItems] = useState<ImageAsset[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [pickerAsset, setPickerAsset] = useState<ImageAsset | null>(null);

  useEffect(() => {
    if (!user) return;
    void Promise.all([
      apiFetch("/api/v1/me/following").then((r) => (r.ok ? r.json() : null)),
      apiFetch("/api/v1/me/feed").then((r) => (r.ok ? r.json() : null))
    ]).then(([fData, feedData]) => {
      setAuthors(fData?.following || []);
      setItems(feedData?.items || []);
    });
  }, [user, apiFetch]);

  const activeAsset = selectedIdx !== null ? items[selectedIdx] ?? null : null;

  return (
    <AppShell>
      <div className="mb-5">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-xs" style={{ color: "var(--fb-text-secondary)" }}>
          {t("subtitle")}
        </p>
      </div>

      {loading ? null : !user ? (
        <div
          className="rounded-3xl border p-8 text-center"
          style={{
            backgroundColor: "var(--fb-surface-container)",
            borderColor: "var(--fb-elevated-surface)"
          }}
        >
          <p className="text-sm font-medium">{t("signInPrompt")}</p>
          <Link
            href={`/${locale}/login`}
            className="mt-3 inline-block rounded-xl px-4 py-2 text-xs font-medium transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98]"
            style={{ backgroundColor: "var(--fb-primary)", color: "var(--fb-on-primary)" }}
          >
            {tCommon("signIn")}
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {authors.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {authors.map((a) => (
                <Link
                  key={a.authorId}
                  href={
                    a.provider === "native"
                      ? `/${locale}/@${encodeURIComponent(a.name)}`
                      : `/${locale}/author/${encodeURIComponent(a.provider)}/${encodeURIComponent(a.name)}`
                  }
                  className="rounded-full border px-3.5 py-1.5 text-xs font-medium"
                  style={{
                    backgroundColor: "var(--fb-surface)",
                    borderColor: "var(--fb-elevated-surface)"
                  }}
                >
                  {a.name} · {a.provider}
                </Link>
              ))}
            </div>
          )}

          {items.length === 0 ? (
            <div
              className="rounded-3xl border p-8 text-center text-xs"
              style={{
                backgroundColor: "var(--fb-surface-container)",
                borderColor: "var(--fb-elevated-surface)",
                color: "var(--fb-text-secondary)"
              }}
            >
              {t("empty")}
            </div>
          ) : (
            <GalleryView
              items={items}
              mode="masonry"
              likedIds={likedIds}
              savedIds={savedIds}
              onOpen={(asset) => {
                setSelectedIdx(items.findIndex((i) => i.id === asset.id));
                void recordView(asset);
              }}
              onToggleLike={(asset) => void toggleLike(asset)}
              onToggleSave={(asset) => void toggleSave(asset)}
              onDownload={(asset) => void recordDownload(asset)}
            />
          )}

          <ImageViewerModal
            asset={activeAsset}
            hasPrev={selectedIdx !== null && selectedIdx > 0}
            hasNext={selectedIdx !== null && selectedIdx < items.length - 1}
            liked={activeAsset ? likedIds.has(activeAsset.id) : false}
            saved={activeAsset ? savedIds.has(activeAsset.id) : false}
            onClose={() => setSelectedIdx(null)}
            onPrev={() => setSelectedIdx((i) => (i !== null && i > 0 ? i - 1 : i))}
            onNext={() => setSelectedIdx((i) => (i !== null && i < items.length - 1 ? i + 1 : i))}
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
        </div>
      )}
    </AppShell>
  );
}
