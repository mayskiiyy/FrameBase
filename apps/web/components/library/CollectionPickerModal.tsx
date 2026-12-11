"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Check, FolderPlus, LayoutGrid, Plus, X } from "lucide-react";
import type { CollectionKind, CollectionSummary, ImageAsset } from "@framebase/shared-types";
import { useAuth } from "@/components/auth/AuthProvider";

interface CollectionPickerModalProps {
  asset: ImageAsset;
  collections: CollectionSummary[];
  onClose: () => void;
  onAdd: (collectionId: string, asset: ImageAsset, note?: string) => Promise<boolean>;
  onCreate: (payload: {
    title: string;
    description?: string;
    visibility?: "private" | "unlisted" | "public";
    kind?: CollectionKind;
  }) => Promise<CollectionSummary | null>;
}

export function CollectionPickerModal({
  asset,
  collections,
  onClose,
  onAdd,
  onCreate
}: CollectionPickerModalProps) {
  const locale = useLocale();
  const t = useTranslations("collections");
  const tCommon = useTranslations("common");
  const tViewer = useTranslations("viewer");
  const { user } = useAuth();
  const [note, setNote] = useState("");
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newKind, setNewKind] = useState<CollectionKind>("collection");
  const [creating, setCreating] = useState(false);

  async function handleAdd(colId: string) {
    setBusyId(colId);
    const ok = await onAdd(colId, asset, note);
    setBusyId(null);
    if (ok) {
      setAddedIds((prev) => new Set(prev).add(colId));
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || creating) return;
    setCreating(true);
    const created = await onCreate({
      title: newTitle.trim(),
      kind: newKind,
      visibility: "private"
    });
    if (created) {
      await onAdd(created.id, asset, note);
      setAddedIds((prev) => new Set(prev).add(created.id));
      setNewTitle("");
    }
    setCreating(false);
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-md rounded-3xl border p-5 shadow-xl"
        style={{
          backgroundColor: "var(--fb-surface)",
          borderColor: "var(--fb-elevated-surface)"
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold">{t("pickerTitle")}</h3>
            <p className="truncate text-xs" style={{ color: "var(--fb-text-secondary)" }}>
              {asset.title || asset.altText || t("untitledFrame")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tViewer("close")}
            className="flex h-8 w-8 items-center justify-center rounded-full"
            style={{ backgroundColor: "var(--fb-surface-container)" }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!user ? (
          <div
            className="rounded-2xl p-4 text-center text-xs"
            style={{ backgroundColor: "var(--fb-surface-container)" }}
          >
            <p className="mb-3">{t("pickerSignInPrompt")}</p>
            <Link
              href={`/${locale}/login`}
              onClick={onClose}
              className="inline-block rounded-xl px-4 py-2 font-medium"
              style={{ backgroundColor: "var(--fb-primary)", color: "var(--fb-on-primary)" }}
            >
              {tCommon("signIn")}
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("notePlaceholder")}
              className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
              style={{
                backgroundColor: "var(--fb-surface-container)",
                borderColor: "var(--fb-elevated-surface)"
              }}
            />

            <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
              {collections.length === 0 ? (
                <p className="py-3 text-center text-xs" style={{ color: "var(--fb-text-secondary)" }}>
                  {t("pickerEmpty")}
                </p>
              ) : (
                collections.map((col) => {
                  const isAdded = addedIds.has(col.id);
                  const kindText = col.kind === "moodboard" ? t("shortMoodboard") : t("shortCollection");
                  const visText =
                    col.visibility === "private"
                      ? t("visPrivate")
                      : col.visibility === "unlisted"
                        ? t("visUnlistedShort")
                        : t("visPublic");
                  return (
                    <button
                      key={col.id}
                      type="button"
                      disabled={busyId === col.id}
                      onClick={() => void handleAdd(col.id)}
                      className="flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left text-xs transition-colors"
                      style={{
                        backgroundColor: isAdded
                          ? "var(--fb-primary-container)"
                          : "var(--fb-surface-container)",
                        borderColor: "var(--fb-elevated-surface)",
                        color: isAdded ? "var(--fb-on-primary-container)" : "var(--fb-text-primary)"
                      }}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-medium">
                          {col.kind === "moodboard" ? (
                            <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <FolderPlus className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <span className="truncate">{col.title}</span>
                        </div>
                        <p className="text-[11px] opacity-75">
                          {t("pickerItemMeta", {
                            kind: kindText,
                            visibility: visText,
                            count: col.itemCount
                          })}
                        </p>
                      </div>
                      {isAdded ? (
                        <Check className="h-4 w-4 shrink-0" />
                      ) : (
                        <Plus className="h-4 w-4 shrink-0 opacity-70" />
                      )}
                    </button>
                  );
                })
              )}
            </div>

            <form
              onSubmit={handleCreate}
              className="space-y-2 rounded-2xl border p-3"
              style={{
                backgroundColor: "var(--fb-surface-container)",
                borderColor: "var(--fb-elevated-surface)"
              }}
            >
              <p className="text-xs font-medium">{t("quickCreate")}</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder={t("newBoardTitle")}
                  className="min-w-0 flex-1 rounded-xl border px-3 py-1.5 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--fb-surface)",
                    borderColor: "var(--fb-elevated-surface)"
                  }}
                />
                <select
                  value={newKind}
                  onChange={(e) => setNewKind(e.target.value as CollectionKind)}
                  className="rounded-xl border px-2 py-1.5 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--fb-surface)",
                    borderColor: "var(--fb-elevated-surface)"
                  }}
                >
                  <option value="collection">{t("shortCollection")}</option>
                  <option value="moodboard">{t("shortMoodboard")}</option>
                </select>
                <button
                  type="submit"
                  disabled={creating || !newTitle.trim()}
                  className="rounded-xl px-3 py-1.5 text-xs font-medium disabled:opacity-50"
                  style={{
                    backgroundColor: "var(--fb-primary)",
                    color: "var(--fb-on-primary)"
                  }}
                >
                  {t("add")}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
