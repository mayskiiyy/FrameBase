"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { UserCheck, UserPlus } from "lucide-react";
import type { ImageAsset } from "@framebase/shared-types";
import { AppShell } from "@/components/navigation/AppShell";
import { GalleryView } from "@/components/gallery/GalleryView";
import { ImageViewerModal } from "@/components/image-viewer/ImageViewerModal";
import { useAuth } from "@/components/auth/AuthProvider";

interface AuthorProfileData {
  id: string;
  provider: string;
  username?: string;
  displayName: string;
  bio?: string;
  location?: string;
  website?: string;
  isNative: boolean;
  publishedCount?: number;
  followerCount: number;
  following: boolean;
}

export function AuthorProfileView({ authorKey }: { authorKey: string }) {
  const t = useTranslations("author");
  const { user, apiFetch } = useAuth();
  const [profile, setProfile] = useState<AuthorProfileData | null>(null);
  const [items, setItems] = useState<ImageAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      fetch(`/api/v1/authors/${encodeURIComponent(authorKey)}`).then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/v1/authors/${encodeURIComponent(authorKey)}/assets`).then((r) => (r.ok ? r.json() : null))
    ])
      .then(([pData, aData]) => {
        if (!active) return;
        setProfile(pData);
        setItems(aData?.items || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authorKey]);

  async function toggleFollow() {
    if (!profile || !user) return;
    const method = profile.following ? "DELETE" : "PUT";
    const res = await apiFetch(`/api/v1/me/following/${encodeURIComponent(profile.id)}`, {
      method
    });
    if (res.ok) {
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              following: !prev.following,
              followerCount: prev.following ? Math.max(0, prev.followerCount - 1) : prev.followerCount + 1
            }
          : prev
      );
    }
  }

  const activeAsset = selectedIdx !== null ? items[selectedIdx] ?? null : null;

  return (
    <AppShell>
      {loading ? (
        <div className="h-40 animate-pulse rounded-3xl" style={{ backgroundColor: "var(--fb-surface-container)" }} />
      ) : !profile ? (
        <div
          className="rounded-3xl border p-8 text-center"
          style={{
            backgroundColor: "var(--fb-surface-container)",
            borderColor: "var(--fb-elevated-surface)"
          }}
        >
          <p className="text-sm font-medium">{t("notFound")}</p>
        </div>
      ) : (
        <div className="space-y-6">
          <section
            className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border p-6"
            style={{
              backgroundColor: "var(--fb-surface)",
              borderColor: "var(--fb-elevated-surface)"
            }}
          >
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-semibold">{profile.displayName}</h1>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                  style={{
                    backgroundColor: "var(--fb-primary-container)",
                    color: "var(--fb-on-primary-container)"
                  }}
                >
                  {profile.isNative ? t("nativeBadge") : t("externalBadge", { provider: profile.provider })}
                </span>
              </div>
              {profile.username && (
                <p className="mt-0.5 text-xs" style={{ color: "var(--fb-text-secondary)" }}>
                  @{profile.username}
                </p>
              )}
              {profile.bio && (
                <p className="mt-2 max-w-2xl text-xs leading-relaxed" style={{ color: "var(--fb-text-secondary)" }}>
                  {profile.bio}
                </p>
              )}
              <p className="mt-2 text-xs font-medium">
                {t("followers", { count: profile.followerCount })}
                {profile.isNative && typeof profile.publishedCount === "number"
                  ? t("publishedPhotos", { count: profile.publishedCount })
                  : ""}
              </p>
            </div>

            {user && (
              <button
                type="button"
                onClick={() => void toggleFollow()}
                className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium"
                style={{
                  backgroundColor: profile.following ? "var(--fb-surface-container)" : "var(--fb-primary)",
                  color: profile.following ? "var(--fb-text-primary)" : "var(--fb-on-primary)"
                }}
              >
                {profile.following ? <UserCheck className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                <span>{profile.following ? t("following") : t("follow")}</span>
              </button>
            )}
          </section>

          {items.length > 0 && (
            <GalleryView
              items={items}
              mode="masonry"
              likedIds={new Set()}
              savedIds={new Set()}
              onOpen={(asset) => setSelectedIdx(items.findIndex((i) => i.id === asset.id))}
              onToggleLike={() => {}}
              onToggleSave={() => {}}
            />
          )}

          <ImageViewerModal
            asset={activeAsset}
            hasPrev={selectedIdx !== null && selectedIdx > 0}
            hasNext={selectedIdx !== null && selectedIdx < items.length - 1}
            liked={false}
            saved={false}
            onClose={() => setSelectedIdx(null)}
            onPrev={() => setSelectedIdx((i) => (i !== null && i > 0 ? i - 1 : i))}
            onNext={() => setSelectedIdx((i) => (i !== null && i < items.length - 1 ? i + 1 : i))}
            onToggleLike={() => {}}
            onToggleSave={() => {}}
          />
        </div>
      )}
    </AppShell>
  );
}
