"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import { FolderHeart, Globe, LayoutGrid, Lock, Plus, Eye } from "lucide-react";
import type { CollectionKind, CollectionSummary, CollectionVisibility } from "@framebase/shared-types";
import { AppShell } from "@/components/navigation/AppShell";
import { useAuth } from "@/components/auth/AuthProvider";

export default function CollectionsPage() {
  const locale = useLocale();
  const { user, loading: authLoading, apiFetch } = useAuth();
  const [tab, setTab] = useState<"mine" | "public">("mine");
  const [kindFilter, setKindFilter] = useState<"all" | CollectionKind>("all");
  const [myCollections, setMyCollections] = useState<CollectionSummary[]>([]);
  const [publicCollections, setPublicCollections] = useState<CollectionSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState<CollectionKind>("collection");
  const [visibility, setVisibility] = useState<CollectionVisibility>("private");
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const pubRes = await fetch("/api/v1/collections/public");
      if (pubRes.ok) {
        const d = (await pubRes.json()) as { items?: CollectionSummary[] };
        setPublicCollections(d.items || []);
      }
      if (user) {
        const myRes = await apiFetch("/api/v1/me/collections");
        if (myRes.ok) {
          const d = (await myRes.json()) as { items?: CollectionSummary[] };
          setMyCollections(d.items || []);
        }
      } else {
        setTab("public");
      }
    } finally {
      setLoading(false);
    }
  }, [user, apiFetch]);

  useEffect(() => {
    if (!authLoading) {
      void loadData();
    }
  }, [authLoading, loadData]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || submitting) return;
    setSubmitting(true);
    const res = await apiFetch("/api/v1/collections", {
      method: "POST",
      body: JSON.stringify({
        title: title.trim(),
        description: description.trim(),
        kind,
        visibility
      })
    });
    setSubmitting(false);
    if (res.ok) {
      setTitle("");
      setDescription("");
      setShowCreate(false);
      setTab("mine");
      await loadData();
    }
  }

  const activeList = useMemo(() => {
    const source = tab === "mine" ? myCollections : publicCollections;
    if (kindFilter === "all") return source;
    return source.filter((c) => c.kind === kindFilter);
  }, [tab, kindFilter, myCollections, publicCollections]);

  return (
    <AppShell>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Collections & Moodboards</h1>
          <p className="text-xs" style={{ color: "var(--fb-text-secondary)" }}>
            Curate private references, shareable galleries, and spatial moodboards.
          </p>
        </div>

        {user && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium"
            style={{ backgroundColor: "var(--fb-primary)", color: "var(--fb-on-primary)" }}
          >
            <Plus className="h-4 w-4" />
            <span>New Board</span>
          </button>
        )}
      </div>

      {showCreate && user && (
        <form
          onSubmit={handleCreate}
          className="mb-6 space-y-4 rounded-3xl border p-5"
          style={{
            backgroundColor: "var(--fb-surface)",
            borderColor: "var(--fb-elevated-surface)"
          }}
        >
          <h2 className="text-base font-semibold">Create Collection or Moodboard</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Board title"
              className="rounded-xl border px-3 py-2 text-sm outline-none sm:col-span-1"
              style={{
                backgroundColor: "var(--fb-surface-container)",
                borderColor: "var(--fb-elevated-surface)"
              }}
            />
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as CollectionKind)}
              className="rounded-xl border px-3 py-2 text-sm outline-none"
              style={{
                backgroundColor: "var(--fb-surface-container)",
                borderColor: "var(--fb-elevated-surface)"
              }}
            >
              <option value="collection">Structured Collection</option>
              <option value="moodboard">Interactive Moodboard</option>
            </select>
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as CollectionVisibility)}
              className="rounded-xl border px-3 py-2 text-sm outline-none"
              style={{
                backgroundColor: "var(--fb-surface-container)",
                borderColor: "var(--fb-elevated-surface)"
              }}
            >
              <option value="private">Private</option>
              <option value="unlisted">Unlisted (Share by link)</option>
              <option value="public">Public</option>
            </select>
          </div>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional description or creative brief..."
            className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
            style={{
              backgroundColor: "var(--fb-surface-container)",
              borderColor: "var(--fb-elevated-surface)"
            }}
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={submitting || !title.trim()}
              className="rounded-xl px-4 py-2 text-xs font-medium disabled:opacity-50"
              style={{ backgroundColor: "var(--fb-primary)", color: "var(--fb-on-primary)" }}
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-xl border px-4 py-2 text-xs font-medium"
              style={{ borderColor: "var(--fb-elevated-surface)" }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {user && (
            <button
              type="button"
              onClick={() => setTab("mine")}
              className="rounded-full px-4 py-1.5 text-xs font-medium"
              style={{
                backgroundColor: tab === "mine" ? "var(--fb-primary)" : "var(--fb-surface-container)",
                color: tab === "mine" ? "var(--fb-on-primary)" : "var(--fb-text-primary)"
              }}
            >
              My Library ({myCollections.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab("public")}
            className="rounded-full px-4 py-1.5 text-xs font-medium"
            style={{
              backgroundColor: tab === "public" ? "var(--fb-primary)" : "var(--fb-surface-container)",
              color: tab === "public" ? "var(--fb-on-primary)" : "var(--fb-text-primary)"
            }}
          >
            Public Curated ({publicCollections.length})
          </button>
        </div>

        <div className="flex gap-1.5">
          {(["all", "collection", "moodboard"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKindFilter(k)}
              className="rounded-xl border px-3 py-1 text-xs capitalize"
              style={{
                backgroundColor:
                  kindFilter === k ? "var(--fb-primary-container)" : "var(--fb-surface)",
                borderColor: "var(--fb-elevated-surface)",
                color:
                  kindFilter === k ? "var(--fb-on-primary-container)" : "var(--fb-text-secondary)"
              }}
            >
              {k}
            </button>
          ))}
        </div>
      </div>

      {!user && tab === "mine" && (
        <div
          className="mb-5 rounded-3xl border p-6 text-center text-xs"
          style={{
            backgroundColor: "var(--fb-surface-container)",
            borderColor: "var(--fb-elevated-surface)"
          }}
        >
          <Link
            href={`/${locale}/login`}
            className="rounded-xl px-4 py-2 font-medium"
            style={{ backgroundColor: "var(--fb-primary)", color: "var(--fb-on-primary)" }}
          >
            Sign in to create collections & moodboards
          </Link>
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-56 animate-pulse rounded-3xl"
              style={{ backgroundColor: "var(--fb-surface-container)" }}
            />
          ))}
        </div>
      ) : activeList.length === 0 ? (
        <div
          className="rounded-3xl border p-10 text-center"
          style={{
            backgroundColor: "var(--fb-surface-container)",
            borderColor: "var(--fb-elevated-surface)"
          }}
        >
          <FolderHeart className="mx-auto mb-3 h-7 w-7" style={{ color: "var(--fb-primary)" }} />
          <p className="text-sm font-medium">No collections or moodboards here yet</p>
          <p className="mt-1 text-xs" style={{ color: "var(--fb-text-secondary)" }}>
            Create a board or add frames directly from the Image Viewer.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {activeList.map((col) => (
            <Link
              key={col.id}
              href={`/${locale}/collections/${encodeURIComponent(col.id)}`}
              className="group overflow-hidden rounded-3xl border transition-transform duration-150 hover:-translate-y-0.5"
              style={{
                backgroundColor: "var(--fb-surface)",
                borderColor: "var(--fb-elevated-surface)"
              }}
            >
              <div
                className="grid h-40 grid-cols-2 gap-0.5 overflow-hidden"
                style={{ backgroundColor: "var(--fb-surface-container)" }}
              >
                {col.previewUrls && col.previewUrls.length > 0 ? (
                  [0, 1, 2, 3].map((slot) =>
                    col.previewUrls[slot] ? (
                      <img
                        key={slot}
                        src={col.previewUrls[slot]}
                        alt={col.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div
                        key={slot}
                        className="h-full w-full"
                        style={{ backgroundColor: "var(--fb-elevated-surface)" }}
                      />
                    )
                  )
                ) : (
                  <div className="col-span-2 flex items-center justify-center">
                    {col.kind === "moodboard" ? (
                      <LayoutGrid className="h-7 w-7 opacity-40" />
                    ) : (
                      <FolderHeart className="h-7 w-7 opacity-40" />
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="truncate text-base font-semibold">{col.title}</h2>
                  <span
                    className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                    style={{
                      backgroundColor: "var(--fb-primary-container)",
                      color: "var(--fb-on-primary-container)"
                    }}
                  >
                    {col.kind === "moodboard" ? (
                      <LayoutGrid className="h-3 w-3" />
                    ) : (
                      <FolderHeart className="h-3 w-3" />
                    )}
                    <span>{col.kind}</span>
                  </span>
                </div>

                {col.description && (
                  <p className="line-clamp-2 text-xs" style={{ color: "var(--fb-text-secondary)" }}>
                    {col.description}
                  </p>
                )}

                <div
                  className="flex items-center justify-between pt-1 text-[11px]"
                  style={{ color: "var(--fb-text-secondary)" }}
                >
                  <span>
                    @{col.ownerUsername} · {col.itemCount} items
                  </span>
                  <span className="inline-flex items-center gap-1 capitalize">
                    {col.visibility === "private" ? (
                      <Lock className="h-3 w-3" />
                    ) : col.visibility === "public" ? (
                      <Globe className="h-3 w-3" />
                    ) : (
                      <Eye className="h-3 w-3" />
                    )}
                    <span>{col.visibility}</span>
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </AppShell>
  );
}
