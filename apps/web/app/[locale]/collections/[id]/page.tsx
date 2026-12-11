"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Copy,
  Download,
  LayoutGrid,
  List,
  StickyNote,
  Trash2
} from "lucide-react";
import type {
  CollectionDetailResponse,
  CollectionItem,
  CollectionKind,
  CollectionVisibility,
  ImageAsset
} from "@framebase/shared-types";
import { AppShell } from "@/components/navigation/AppShell";
import { ImageViewerModal } from "@/components/image-viewer/ImageViewerModal";
import { MoodboardCanvas } from "@/components/library/MoodboardCanvas";
import { usePersonalLibrary } from "@/components/library/usePersonalLibrary";
import { useAuth } from "@/components/auth/AuthProvider";

export default function CollectionDetailPage() {
  const params = useParams<{ id: string }>();
  const id = decodeURIComponent(params.id);
  const locale = useLocale();
  const t = useTranslations("collections");
  const tCommon = useTranslations("common");
  const tViewer = useTranslations("viewer");
  const router = useRouter();
  const { apiFetch } = useAuth();
  const { likedIds, savedIds, toggleLike, toggleSave, recordView, recordDownload } =
    usePersonalLibrary();

  const [detail, setDetail] = useState<CollectionDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editVisibility, setEditVisibility] = useState<CollectionVisibility>("private");
  const [editingMeta, setEditingMeta] = useState(false);

  const loadCollection = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await apiFetch(`/api/v1/collections/${encodeURIComponent(id)}`);
      if (!res.ok) {
        setErrorMsg(
          res.status === 403
            ? t("privateError")
            : t("notFound")
        );
        setDetail(null);
        return;
      }
      const data = (await res.json()) as CollectionDetailResponse;
      setDetail(data);
      setEditTitle(data.collection.title);
      setEditDescription(data.collection.description);
      setEditVisibility(data.collection.visibility);
    } finally {
      setLoading(false);
    }
  }, [id, apiFetch, t]);

  useEffect(() => {
    void loadCollection();
  }, [loadCollection]);

  async function saveMeta(e: React.FormEvent) {
    e.preventDefault();
    const res = await apiFetch(`/api/v1/collections/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({
        title: editTitle,
        description: editDescription,
        visibility: editVisibility
      })
    });
    if (res.ok) {
      setEditingMeta(false);
      await loadCollection();
    }
  }

  async function switchKind(nextKind: CollectionKind) {
    const res = await apiFetch(`/api/v1/collections/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({ kind: nextKind })
    });
    if (res.ok) {
      await loadCollection();
    }
  }

  async function handleUpdateItem(
    itemId: string,
    patch: Partial<
      Pick<CollectionItem, "note" | "position" | "posX" | "posY" | "width" | "height" | "zIndex">
    >
  ) {
    const res = await apiFetch(
      `/api/v1/collections/${encodeURIComponent(id)}/items/${encodeURIComponent(itemId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(patch)
      }
    );
    if (res.ok) {
      setDetail((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it))
        };
      });
    }
  }

  async function handleRemoveItem(itemId: string) {
    const res = await apiFetch(
      `/api/v1/collections/${encodeURIComponent(id)}/items/${encodeURIComponent(itemId)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      await loadCollection();
    }
  }

  async function moveItem(index: number, delta: -1 | 1) {
    if (!detail) return;
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= detail.items.length) return;
    const a = detail.items[index];
    const b = detail.items[targetIdx];
    if (!a || !b) return;
    await Promise.all([
      handleUpdateItem(a.id, { position: targetIdx }),
      handleUpdateItem(b.id, { position: index })
    ]);
    await loadCollection();
  }

  async function deleteCollection() {
    const res = await apiFetch(`/api/v1/collections/${encodeURIComponent(id)}`, {
      method: "DELETE"
    });
    if (res.ok) {
      router.push(`/${locale}/collections`);
    }
  }

  async function copyShareLink() {
    const url = window.location.href;
    await navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  }

  function exportJSON() {
    if (!detail) return;
    const blob = new Blob([JSON.stringify(detail, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `framebase-${detail.collection.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const items = detail?.items || [];
  const assets: ImageAsset[] = items.map((i) => i.asset);
  const activeAsset = selectedIdx !== null ? assets[selectedIdx] ?? null : null;

  function kindLabel(k: CollectionKind) {
    return k === "moodboard" ? t("shortMoodboard") : t("shortCollection");
  }

  function visibilityLabel(v: CollectionVisibility) {
    if (v === "private") return t("visPrivate");
    if (v === "unlisted") return t("visUnlistedShort");
    return t("visPublic");
  }

  return (
    <AppShell>
      <div className="mb-4">
        <Link
          href={`/${locale}/collections`}
          className="inline-flex items-center gap-1.5 text-xs font-medium hover:underline"
          style={{ color: "var(--fb-text-secondary)" }}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{t("backToCollections")}</span>
        </Link>
      </div>

      {loading ? (
        <div
          className="h-64 animate-pulse rounded-3xl"
          style={{ backgroundColor: "var(--fb-surface-container)" }}
        />
      ) : errorMsg || !detail ? (
        <div
          className="rounded-3xl border p-8 text-center text-sm"
          style={{
            backgroundColor: "var(--fb-surface-container)",
            borderColor: "var(--fb-elevated-surface)"
          }}
        >
          {errorMsg || t("notFoundShort")}
        </div>
      ) : (
        <div className="space-y-6">
          <section
            className="rounded-3xl border p-5"
            style={{
              backgroundColor: "var(--fb-surface)",
              borderColor: "var(--fb-elevated-surface)"
            }}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-semibold">{detail.collection.title}</h1>
                  <span
                    className="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                    style={{
                      backgroundColor: "var(--fb-primary-container)",
                      color: "var(--fb-on-primary-container)"
                    }}
                  >
                    {kindLabel(detail.collection.kind)} · {visibilityLabel(detail.collection.visibility)}
                  </span>
                </div>
                {detail.collection.description && (
                  <p className="mt-1 text-xs" style={{ color: "var(--fb-text-secondary)" }}>
                    {detail.collection.description}
                  </p>
                )}
                <p className="mt-2 text-xs" style={{ color: "var(--fb-text-secondary)" }}>
                  {t("curatedBy", { username: detail.collection.ownerUsername, count: items.length })}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void copyShareLink()}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--fb-surface-container)]"
                  style={{ borderColor: "var(--fb-elevated-surface)" }}
                >
                  {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedLink ? tViewer("copied") : t("shareLink")}</span>
                </button>
                <button
                  type="button"
                  onClick={exportJSON}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--fb-surface-container)]"
                  style={{ borderColor: "var(--fb-elevated-surface)" }}
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{tCommon("exportJson")}</span>
                </button>

                {detail.collection.isOwner && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        void switchKind(
                          detail.collection.kind === "moodboard" ? "collection" : "moodboard"
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--fb-surface-container)]"
                      style={{ borderColor: "var(--fb-elevated-surface)" }}
                    >
                      {detail.collection.kind === "moodboard" ? (
                        <>
                          <List className="h-3.5 w-3.5" />
                          <span>{t("switchToList")}</span>
                        </>
                      ) : (
                        <>
                          <LayoutGrid className="h-3.5 w-3.5" />
                          <span>{t("switchToMoodboard")}</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingMeta((v) => !v)}
                      className="rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--fb-surface-container)]"
                      style={{ borderColor: "var(--fb-elevated-surface)" }}
                    >
                      {t("editInfo")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteCollection()}
                      className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--fb-surface-container)]"
                      style={{
                        borderColor: "var(--fb-elevated-surface)",
                        color: "var(--fb-error)"
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{tCommon("delete")}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {editingMeta && detail.collection.isOwner && (
              <form onSubmit={saveMeta} className="mt-4 space-y-3 border-t pt-4" style={{ borderColor: "var(--fb-elevated-surface)" }}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="rounded-xl border px-3 py-2 text-sm outline-none"
                    style={{
                      backgroundColor: "var(--fb-surface-container)",
                      borderColor: "var(--fb-elevated-surface)"
                    }}
                  />
                  <select
                    value={editVisibility}
                    onChange={(e) => setEditVisibility(e.target.value as CollectionVisibility)}
                    className="rounded-xl border px-3 py-2 text-sm outline-none"
                    style={{
                      backgroundColor: "var(--fb-surface-container)",
                      borderColor: "var(--fb-elevated-surface)"
                    }}
                  >
                    <option value="private">{t("visPrivate")}</option>
                    <option value="unlisted">{t("visUnlistedShort")}</option>
                    <option value="public">{t("visPublic")}</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
                  style={{
                    backgroundColor: "var(--fb-surface-container)",
                    borderColor: "var(--fb-elevated-surface)"
                  }}
                />
                <button
                  type="submit"
                  className="rounded-xl px-4 py-2 text-xs font-medium"
                  style={{ backgroundColor: "var(--fb-primary)", color: "var(--fb-on-primary)" }}
                >
                  {tCommon("saveChanges")}
                </button>
              </form>
            )}
          </section>

          {items.length === 0 ? (
            <div
              className="rounded-3xl border p-10 text-center text-xs"
              style={{
                backgroundColor: "var(--fb-surface-container)",
                borderColor: "var(--fb-elevated-surface)",
                color: "var(--fb-text-secondary)"
              }}
            >
              {t("emptyBoard")}
            </div>
          ) : detail.collection.kind === "moodboard" ? (
            <MoodboardCanvas
              items={items}
              isOwner={detail.collection.isOwner}
              onOpenAsset={(asset) => {
                setSelectedIdx(assets.findIndex((a) => a.id === asset.id));
                void recordView(asset);
              }}
              onUpdateItem={handleUpdateItem}
              onRemoveItem={handleRemoveItem}
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {items.map((item, idx) => {
                const title = item.asset.title || item.asset.altText || tCommon("untitled");
                return (
                  <article
                    key={item.id}
                    className="overflow-hidden rounded-2xl border"
                    style={{
                      backgroundColor: "var(--fb-surface)",
                      borderColor: "var(--fb-elevated-surface)"
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedIdx(idx);
                        void recordView(item.asset);
                      }}
                      className="block w-full text-left"
                    >
                      <img
                        src={item.asset.previewUrl || item.asset.thumbnailUrl}
                        alt={title}
                        className="aspect-[4/3] w-full object-cover"
                      />
                    </button>
                    <div className="space-y-2 p-3 text-xs">
                      <p className="truncate font-medium">{title}</p>
                      <p className="truncate text-[11px]" style={{ color: "var(--fb-text-secondary)" }}>
                        {item.asset.authorName || item.asset.originalSource}
                      </p>
                      {item.note && (
                        <p
                          className="flex items-start gap-1 rounded-xl p-2 text-[11px]"
                          style={{ backgroundColor: "var(--fb-surface-container)" }}
                        >
                          <StickyNote className="mt-0.5 h-3 w-3 shrink-0" />
                          <span>{item.note}</span>
                        </p>
                      )}
                      {detail.collection.isOwner && (
                        <div className="flex items-center justify-between pt-1">
                          <div className="flex gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => void moveItem(idx, -1)}
                              aria-label={t("moveUp")}
                              className="rounded-lg border p-1.5 disabled:opacity-40"
                              style={{ borderColor: "var(--fb-elevated-surface)" }}
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === items.length - 1}
                              onClick={() => void moveItem(idx, 1)}
                              aria-label={t("moveDown")}
                              className="rounded-lg border p-1.5 disabled:opacity-40"
                              style={{ borderColor: "var(--fb-elevated-surface)" }}
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleRemoveItem(item.id)}
                            aria-label={t("removeItem")}
                            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px]"
                            style={{
                              borderColor: "var(--fb-elevated-surface)",
                              color: "var(--fb-error)"
                            }}
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>{t("remove")}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      <ImageViewerModal
        asset={activeAsset}
        hasPrev={selectedIdx !== null && selectedIdx > 0}
        hasNext={selectedIdx !== null && selectedIdx < assets.length - 1}
        liked={activeAsset ? likedIds.has(activeAsset.id) : false}
        saved={activeAsset ? savedIds.has(activeAsset.id) : false}
        onClose={() => setSelectedIdx(null)}
        onPrev={() => setSelectedIdx((i) => (i !== null && i > 0 ? i - 1 : i))}
        onNext={() => setSelectedIdx((i) => (i !== null && i < assets.length - 1 ? i + 1 : i))}
        onToggleLike={(asset) => void toggleLike(asset)}
        onToggleSave={(asset) => void toggleSave(asset)}
        onRecordDownload={(asset) => void recordDownload(asset)}
      />
    </AppShell>
  );
}
