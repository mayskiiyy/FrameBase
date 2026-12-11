"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { EyeOff, Send, Trash2 } from "lucide-react";
import { AppShell } from "@/components/navigation/AppShell";
import { useAuth } from "@/components/auth/AuthProvider";

interface MyPhoto {
  id: string;
  title: string;
  thumbnailUrl: string;
  licenseCode: string;
  publicationStatus: string;
  width: number;
  height: number;
  rejectionReason?: string;
}

interface StorageInfo {
  userBytesUsed: number;
  userQuotaBytes: number;
  photoCount: number;
}

export default function StudioPage() {
  const locale = useLocale();
  const t = useTranslations("studio");
  const tCommon = useTranslations("common");
  const { user, loading, apiFetch } = useAuth();
  const [photos, setPhotos] = useState<MyPhoto[]>([]);
  const [storage, setStorage] = useState<StorageInfo | null>(null);

  const loadData = useCallback(async () => {
    const [pRes, sRes] = await Promise.all([
      apiFetch("/api/v1/me/photos"),
      apiFetch("/api/v1/me/storage")
    ]);
    if (pRes.ok) {
      const pData = (await pRes.json()) as { items?: MyPhoto[] };
      setPhotos(pData.items || []);
    }
    if (sRes.ok) {
      setStorage((await sRes.json()) as StorageInfo);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (user) {
      void loadData();
    }
  }, [user, loadData]);

  async function submitPhoto(id: string) {
    const res = await apiFetch(`/api/v1/photos/${encodeURIComponent(id)}/submit`, { method: "POST" });
    if (res.ok) await loadData();
  }

  async function hidePhoto(id: string) {
    const res = await apiFetch(`/api/v1/photos/${encodeURIComponent(id)}/hide`, { method: "POST" });
    if (res.ok) await loadData();
  }

  async function deletePhoto(id: string) {
    const res = await apiFetch(`/api/v1/photos/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) await loadData();
  }

  const usedMB = storage ? (storage.userBytesUsed / (1024 * 1024)).toFixed(2) : "0.00";
  const maxMB = storage ? Math.round(storage.userQuotaBytes / (1024 * 1024)) : 250;

  function statusLabel(status: string) {
    if (status === "draft" || status === "pending" || status === "published" || status === "rejected" || status === "hidden") {
      return t(`statuses.${status}`);
    }
    return status;
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">{t("title")}</h1>
            <p className="text-xs" style={{ color: "var(--fb-text-secondary)" }}>
              {t("subtitle", { usedMB, maxMB })}
            </p>
          </div>
          <Link
            href={`/${locale}/upload`}
            className="rounded-xl px-4 py-2 text-xs font-medium transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98]"
            style={{ backgroundColor: "var(--fb-primary)", color: "var(--fb-on-primary)" }}
          >
            {t("uploadPhoto")}
          </Link>
        </div>

        {loading ? null : !user ? (
          <div
            className="rounded-3xl border p-8 text-center"
            style={{
              backgroundColor: "var(--fb-surface-container)",
              borderColor: "var(--fb-elevated-surface)"
            }}
          >
            <Link
              href={`/${locale}/login`}
              className="rounded-xl px-4 py-2 text-xs font-medium transition-all duration-150 hover:opacity-90"
              style={{ backgroundColor: "var(--fb-primary)", color: "var(--fb-on-primary)" }}
            >
              {t("signInToAccess")}
            </Link>
          </div>
        ) : photos.length === 0 ? (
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
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {photos.map((photo) => (
              <div
                key={photo.id}
                className="overflow-hidden rounded-2xl border"
                style={{
                  backgroundColor: "var(--fb-surface)",
                  borderColor: "var(--fb-elevated-surface)"
                }}
              >
                <img
                  src={photo.thumbnailUrl}
                  alt={photo.title}
                  className="aspect-[4/3] w-full object-cover"
                />
                <div className="space-y-2 p-4 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="truncate text-sm font-semibold">{photo.title}</h2>
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                      style={{
                        backgroundColor: "var(--fb-primary-container)",
                        color: "var(--fb-on-primary-container)"
                      }}
                    >
                      {statusLabel(photo.publicationStatus)}
                    </span>
                  </div>
                  <p style={{ color: "var(--fb-text-secondary)" }}>
                    {photo.width} × {photo.height} · {photo.licenseCode}
                  </p>
                  {photo.rejectionReason && photo.publicationStatus === "rejected" && (
                    <p style={{ color: "var(--fb-error)" }}>{t("reason", { reason: photo.rejectionReason })}</p>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {(photo.publicationStatus === "draft" ||
                      photo.publicationStatus === "rejected" ||
                      photo.publicationStatus === "hidden") && (
                      <button
                        type="button"
                        onClick={() => void submitPhoto(photo.id)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-medium transition-opacity hover:opacity-90"
                        style={{ backgroundColor: "var(--fb-primary)", color: "var(--fb-on-primary)" }}
                      >
                        <Send className="h-3 w-3" />
                        <span>{t("submit")}</span>
                      </button>
                    )}
                    {photo.publicationStatus === "published" && (
                      <button
                        type="button"
                        onClick={() => void hidePhoto(photo.id)}
                        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 transition-colors hover:bg-[var(--fb-surface-container)]"
                        style={{ borderColor: "var(--fb-elevated-surface)" }}
                      >
                        <EyeOff className="h-3 w-3" />
                        <span>{t("hide")}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void deletePhoto(photo.id)}
                      className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 transition-colors hover:bg-[var(--fb-surface-container)]"
                      style={{ borderColor: "var(--fb-elevated-surface)", color: "var(--fb-error)" }}
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>{tCommon("delete")}</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
