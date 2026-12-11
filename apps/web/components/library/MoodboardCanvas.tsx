"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowUpToLine, Grid2x2, Maximize2, Minimize2, Move, StickyNote, Trash2 } from "lucide-react";
import type { CollectionItem, ImageAsset } from "@framebase/shared-types";

interface MoodboardCanvasProps {
  items: CollectionItem[];
  isOwner: boolean;
  onOpenAsset: (asset: ImageAsset) => void;
  onUpdateItem: (
    itemId: string,
    patch: Partial<Pick<CollectionItem, "note" | "posX" | "posY" | "width" | "height" | "zIndex">>
  ) => Promise<void>;
  onRemoveItem: (itemId: string) => Promise<void>;
}

export function MoodboardCanvas({
  items,
  isOwner,
  onOpenAsset,
  onUpdateItem,
  onRemoveItem
}: MoodboardCanvasProps) {
  const t = useTranslations("moodboard");
  const tCommon = useTranslations("common");
  const [localPositions, setLocalPositions] = useState<
    Record<string, { posX: number; posY: number; width: number; zIndex: number }>
  >({});
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const dragRef = useRef<{
    itemId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    zIndex: number;
  } | null>(null);

  function getRect(item: CollectionItem) {
    const override = localPositions[item.id];
    return {
      posX: override?.posX ?? item.posX,
      posY: override?.posY ?? item.posY,
      width: override?.width ?? item.width,
      zIndex: override?.zIndex ?? item.zIndex
    };
  }

  function maxZ() {
    let m = 1;
    for (const item of items) {
      const z = localPositions[item.id]?.zIndex ?? item.zIndex;
      if (z > m) m = z;
    }
    return m;
  }

  function handlePointerDown(e: React.PointerEvent, item: CollectionItem) {
    if (!isOwner) return;
    if ((e.target as HTMLElement).closest("button,input,textarea")) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const rect = getRect(item);
    const nextZ = maxZ() + 1;
    dragRef.current = {
      itemId: item.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: rect.posX,
      origY: rect.posY,
      zIndex: nextZ
    };
    setLocalPositions((prev) => ({
      ...prev,
      [item.id]: { ...rect, zIndex: nextZ }
    }));
  }

  function handlePointerMove(e: React.PointerEvent) {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    const nextX = Math.max(8, Math.round(drag.origX + dx));
    const nextY = Math.max(8, Math.round(drag.origY + dy));
    setLocalPositions((prev) => ({
      ...prev,
      [drag.itemId]: {
        posX: nextX,
        posY: nextY,
        width: prev[drag.itemId]?.width ?? 250,
        zIndex: drag.zIndex
      }
    }));
  }

  async function handlePointerUp(e: React.PointerEvent) {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore release failure
    }
    const finalRect = localPositions[drag.itemId];
    if (finalRect) {
      await onUpdateItem(drag.itemId, {
        posX: finalRect.posX,
        posY: finalRect.posY,
        zIndex: finalRect.zIndex
      });
    }
  }

  async function autoArrange() {
    if (!isOwner) return;
    const cols = 4;
    const updates = items.map((item, idx) => {
      const posX = (idx % cols) * 280 + 24;
      const posY = Math.floor(idx / cols) * 280 + 24;
      return { id: item.id, posX, posY, width: 250, zIndex: idx + 1 };
    });
    const nextMap: Record<string, { posX: number; posY: number; width: number; zIndex: number }> = {};
    for (const u of updates) {
      nextMap[u.id] = { posX: u.posX, posY: u.posY, width: u.width, zIndex: u.zIndex };
    }
    setLocalPositions(nextMap);
    await Promise.all(
      updates.map((u) =>
        onUpdateItem(u.id, { posX: u.posX, posY: u.posY, width: u.width, zIndex: u.zIndex })
      )
    );
  }

  let canvasHeight = 640;
  let canvasWidth = 1160;
  for (const item of items) {
    const r = getRect(item);
    canvasHeight = Math.max(canvasHeight, r.posY + 340);
    canvasWidth = Math.max(canvasWidth, r.posX + r.width + 40);
  }

  return (
    <div className="space-y-3">
      {isOwner && items.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5" style={{ color: "var(--fb-text-secondary)" }}>
            <Move className="h-3.5 w-3.5" />
            <span>{t("hint")}</span>
          </span>
          <button
            type="button"
            onClick={() => void autoArrange()}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-medium transition-colors hover:bg-[var(--fb-surface-container)]"
            style={{
              backgroundColor: "var(--fb-surface)",
              borderColor: "var(--fb-elevated-surface)"
            }}
          >
            <Grid2x2 className="h-3.5 w-3.5" />
            <span>{t("autoArrange")}</span>
          </button>
        </div>
      )}

      <div
        className="relative overflow-auto rounded-3xl border"
        style={{
          backgroundColor: "var(--fb-surface-container)",
          borderColor: "var(--fb-elevated-surface)",
          backgroundImage:
            "radial-gradient(circle, color-mix(in srgb, var(--fb-outline) 28%, transparent) 1px, transparent 1px)",
          backgroundSize: "20px 20px",
          minHeight: "560px"
        }}
      >
        <div className="relative" style={{ width: `${canvasWidth}px`, height: `${canvasHeight}px` }}>
          {items.map((item) => {
            const rect = getRect(item);
            const title = item.asset.title || item.asset.altText || tCommon("untitled");
            const isEditingNote = editingNoteId === item.id;
            return (
              <div
                key={item.id}
                onPointerDown={(e) => handlePointerDown(e, item)}
                onPointerMove={handlePointerMove}
                onPointerUp={(e) => void handlePointerUp(e)}
                className={`group absolute overflow-hidden rounded-2xl border shadow-md transition-shadow ${
                  isOwner ? "cursor-grab active:cursor-grabbing" : ""
                }`}
                style={{
                  left: `${rect.posX}px`,
                  top: `${rect.posY}px`,
                  width: `${rect.width}px`,
                  zIndex: rect.zIndex,
                  backgroundColor: "var(--fb-surface)",
                  borderColor: "var(--fb-elevated-surface)",
                  touchAction: "none"
                }}
              >
                <div className="relative">
                  <img
                    src={item.asset.previewUrl || item.asset.thumbnailUrl}
                    alt={title}
                    draggable={false}
                    className="w-full select-none object-cover"
                    style={{
                      aspectRatio: item.asset.aspectRatio ? String(item.asset.aspectRatio) : "4 / 3"
                    }}
                  />
                  <div className="absolute right-2 top-2 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => onOpenAsset(item.asset)}
                      aria-label={t("inspect")}
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                    </button>
                    {isOwner && (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            const nextW = Math.min(480, rect.width + 50);
                            setLocalPositions((p) => ({ ...p, [item.id]: { ...rect, width: nextW } }));
                            await onUpdateItem(item.id, { width: nextW });
                          }}
                          aria-label={t("widen")}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white"
                        >
                          <ArrowUpToLine className="h-3.5 w-3.5 rotate-90" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const nextW = Math.max(160, rect.width - 50);
                            setLocalPositions((p) => ({ ...p, [item.id]: { ...rect, width: nextW } }));
                            await onUpdateItem(item.id, { width: nextW });
                          }}
                          aria-label={t("narrow")}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white"
                        >
                          <Minimize2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onRemoveItem(item.id)}
                          aria-label={t("remove")}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5 p-2.5 text-xs">
                  <p className="truncate font-medium">{title}</p>
                  {isEditingNote ? (
                    <div className="flex gap-1">
                      <input
                        type="text"
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        placeholder={t("addNotePlaceholder")}
                        className="min-w-0 flex-1 rounded-lg border px-2 py-1 text-[11px] outline-none"
                        style={{
                          backgroundColor: "var(--fb-surface-container)",
                          borderColor: "var(--fb-elevated-surface)"
                        }}
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await onUpdateItem(item.id, { note: noteDraft });
                          setEditingNoteId(null);
                        }}
                        className="rounded-lg px-2 py-1 text-[11px] font-medium"
                        style={{
                          backgroundColor: "var(--fb-primary)",
                          color: "var(--fb-on-primary)"
                        }}
                      >
                        {t("save")}
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className="line-clamp-2 text-[11px]"
                        style={{ color: "var(--fb-text-secondary)" }}
                      >
                        {item.note || (isOwner ? t("addNotePrompt") : "")}
                      </p>
                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoteId(item.id);
                            setNoteDraft(item.note || "");
                          }}
                          aria-label={t("editNote")}
                          className="shrink-0 rounded-md p-1 opacity-70 hover:opacity-100"
                        >
                          <StickyNote className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
