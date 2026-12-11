"use client";

import { useEffect, useState } from "react";
import { Bell, Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { AppShell } from "@/components/navigation/AppShell";
import { useAuth } from "@/components/auth/AuthProvider";

interface NotificationItem {
  id: string;
  kind: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export default function NotificationsPage() {
  const t = useTranslations("notifications");
  const { user, apiFetch } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);

  useEffect(() => {
    if (!user) return;
    void apiFetch("/api/v1/me/notifications")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { notifications?: NotificationItem[] } | null) => {
        if (d?.notifications) setItems(d.notifications);
      });
  }, [user, apiFetch]);

  async function markRead(id: string) {
    const res = await apiFetch(`/api/v1/me/notifications/${encodeURIComponent(id)}`, {
      method: "PATCH"
    });
    if (res.ok) {
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    }
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-4">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        {items.length === 0 ? (
          <div
            className="rounded-3xl border p-8 text-center text-xs"
            style={{
              backgroundColor: "var(--fb-surface-container)",
              borderColor: "var(--fb-elevated-surface)",
              color: "var(--fb-text-secondary)"
            }}
          >
            <Bell className="mx-auto mb-2 h-6 w-6" />
            {t("empty")}
          </div>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              className="flex items-start justify-between gap-3 rounded-2xl border p-4 text-xs"
              style={{
                backgroundColor: n.read ? "var(--fb-surface)" : "var(--fb-surface-container)",
                borderColor: "var(--fb-elevated-surface)"
              }}
            >
              <div>
                <p className="text-sm font-semibold">{n.title}</p>
                <p className="mt-1" style={{ color: "var(--fb-text-secondary)" }}>
                  {n.body}
                </p>
              </div>
              {!n.read && (
                <button
                  type="button"
                  onClick={() => void markRead(n.id)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1"
                  style={{ borderColor: "var(--fb-elevated-surface)" }}
                >
                  <Check className="h-3 w-3" />
                  <span>{t("markRead")}</span>
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </AppShell>
  );
}
