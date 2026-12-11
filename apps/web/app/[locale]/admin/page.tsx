"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle, XCircle } from "lucide-react";
import { AppShell } from "@/components/navigation/AppShell";
import { useAuth } from "@/components/auth/AuthProvider";

interface QueueItem {
  id: string;
  title: string;
  altText: string;
  previewUrl: string;
  licenseCode: string;
  username: string;
  displayName: string;
  tags: string;
}

export default function AdminModerationPage() {
  const t = useTranslations("admin");
  const { user, apiFetch } = useAuth();
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});

  const loadQueue = useCallback(async () => {
    const res = await apiFetch("/api/v1/admin/moderation/queue");
    if (res.ok) {
      const data = (await res.json()) as { items?: QueueItem[] };
      setQueue(data.items || []);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (user && (user.role === "moderator" || user.role === "admin")) {
      void loadQueue();
    }
  }, [user, loadQueue]);

  async function approve(id: string) {
    const res = await apiFetch(`/api/v1/admin/moderation/${encodeURIComponent(id)}/approve`, {
      method: "POST"
    });
    if (res.ok) await loadQueue();
  }

  async function reject(id: string) {
    const res = await apiFetch(`/api/v1/admin/moderation/${encodeURIComponent(id)}/reject`, {
      method: "POST",
      body: JSON.stringify({ reason: rejectReasons[id] || t("defaultRejectReason") })
    });
    if (res.ok) await loadQueue();
  }

  const authorized = user && (user.role === "moderator" || user.role === "admin");

  return (
    <AppShell>
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        {!authorized ? (
          <div
            className="rounded-3xl border p-8 text-sm"
            style={{
              backgroundColor: "var(--fb-surface-container)",
              borderColor: "var(--fb-elevated-surface)"
            }}
          >
            {t("roleRequired")}
          </div>
        ) : queue.length === 0 ? (
          <div
            className="rounded-3xl border p-8 text-center text-xs"
            style={{
              backgroundColor: "var(--fb-surface-container)",
              borderColor: "var(--fb-elevated-surface)",
              color: "var(--fb-text-secondary)"
            }}
          >
            {t("emptyQueue")}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {queue.map((item) => (
              <div
                key={item.id}
                className="overflow-hidden rounded-3xl border"
                style={{
                  backgroundColor: "var(--fb-surface)",
                  borderColor: "var(--fb-elevated-surface)"
                }}
              >
                <img
                  src={item.previewUrl}
                  alt={item.altText}
                  className="aspect-[16/10] w-full object-cover"
                />
                <div className="space-y-3 p-4 text-xs">
                  <div>
                    <h2 className="text-base font-semibold">{item.title}</h2>
                    <p style={{ color: "var(--fb-text-secondary)" }}>
                      @{item.username} · {item.licenseCode} · {item.tags}
                    </p>
                  </div>
                  <input
                    type="text"
                    placeholder={t("rejectPlaceholder")}
                    value={rejectReasons[item.id] || ""}
                    onChange={(e) =>
                      setRejectReasons((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    className="w-full rounded-xl border px-3 py-2 outline-none"
                    style={{
                      backgroundColor: "var(--fb-surface-container)",
                      borderColor: "var(--fb-elevated-surface)"
                    }}
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void approve(item.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 font-medium"
                      style={{ backgroundColor: "var(--fb-primary)", color: "var(--fb-on-primary)" }}
                    >
                      <CheckCircle className="h-4 w-4" />
                      <span>{t("approve")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void reject(item.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 font-medium transition-colors hover:bg-[var(--fb-surface-container)]"
                      style={{ borderColor: "var(--fb-elevated-surface)", color: "var(--fb-error)" }}
                    >
                      <XCircle className="h-4 w-4" />
                      <span>{t("reject")}</span>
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
