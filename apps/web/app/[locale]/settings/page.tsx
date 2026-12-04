"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import { AppShell } from "@/components/navigation/AppShell";
import { useAuth } from "@/components/auth/AuthProvider";

interface SessionItem {
  id: string;
  userAgent: string;
  createdAt: string;
  current: boolean;
}

export default function SettingsPage() {
  const locale = useLocale();
  const { user, loading, apiFetch, logout } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [location, setLocation] = useState("");
  const [website, setWebsite] = useState("");
  const [safeSearch, setSafeSearch] = useState(true);
  const [saveHistory, setSaveHistory] = useState(true);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (!user) return;
    void Promise.all([
      apiFetch("/api/v1/me").then((r) => (r.ok ? r.json() : null)),
      apiFetch("/api/v1/me/settings").then((r) => (r.ok ? r.json() : null)),
      apiFetch("/api/v1/auth/sessions").then((r) => (r.ok ? r.json() : null))
    ]).then(([me, settings, sess]) => {
      if (me) {
        setDisplayName(me.displayName || "");
        setBio(me.bio || "");
        setLocation(me.location || "");
        setWebsite(me.website || "");
      }
      if (settings) {
        setSafeSearch(Boolean(settings.safeSearch));
        setSaveHistory(Boolean(settings.saveHistory));
      }
      if (sess?.sessions) {
        setSessions(sess.sessions);
      }
    });
  }, [user, apiFetch]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setStatus("");
    const res = await apiFetch("/api/v1/me", {
      method: "PATCH",
      body: JSON.stringify({ displayName, bio, location, website })
    });
    const sRes = await apiFetch("/api/v1/me/settings", {
      method: "PATCH",
      body: JSON.stringify({ safeSearch, saveHistory })
    });
    if (res.ok && sRes.ok) {
      setStatus("Saved");
    } else {
      setStatus("Failed to save");
    }
  }

  async function exportMyData() {
    const res = await apiFetch("/api/v1/me/export", { method: "POST" });
    if (!res.ok) return;
    const blob = new Blob([await res.text()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "framebase-account-export.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function revokeSession(id: string) {
    const res = await apiFetch(`/api/v1/auth/sessions/${encodeURIComponent(id)}`, {
      method: "DELETE"
    });
    if (res.ok) {
      setSessions((prev) => prev.filter((s) => s.id !== id));
    }
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <h1 className="text-2xl font-semibold">Settings</h1>

        {loading ? (
          <p className="text-xs" style={{ color: "var(--fb-text-secondary)" }}>
            Loading...
          </p>
        ) : !user ? (
          <div
            className="rounded-3xl border p-6"
            style={{
              backgroundColor: "var(--fb-surface-container)",
              borderColor: "var(--fb-elevated-surface)"
            }}
          >
            <p className="text-sm font-medium">Sign in to manage account settings and active sessions.</p>
            <Link
              href={`/${locale}/login`}
              className="mt-3 inline-block rounded-xl px-4 py-2 text-xs font-medium"
              style={{ backgroundColor: "var(--fb-primary)", color: "var(--fb-on-primary)" }}
            >
              Sign in
            </Link>
          </div>
        ) : (
          <>
            <form
              onSubmit={saveProfile}
              className="space-y-4 rounded-3xl border p-6"
              style={{
                backgroundColor: "var(--fb-surface)",
                borderColor: "var(--fb-elevated-surface)"
              }}
            >
              <h2 className="text-base font-semibold">Profile & Preferences</h2>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Display name</label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
                    style={{
                      backgroundColor: "var(--fb-surface-container)",
                      borderColor: "var(--fb-elevated-surface)"
                    }}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Location</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
                    style={{
                      backgroundColor: "var(--fb-surface-container)",
                      borderColor: "var(--fb-elevated-surface)"
                    }}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">Website</label>
                <input
                  type="url"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
                  style={{
                    backgroundColor: "var(--fb-surface-container)",
                    borderColor: "var(--fb-elevated-surface)"
                  }}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">Bio</label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
                  style={{
                    backgroundColor: "var(--fb-surface-container)",
                    borderColor: "var(--fb-elevated-surface)"
                  }}
                />
              </div>

              <div className="flex flex-wrap gap-5 text-xs">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={safeSearch}
                    onChange={(e) => setSafeSearch(e.target.checked)}
                  />
                  <span>Safe Search enabled</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={saveHistory}
                    onChange={(e) => setSaveHistory(e.target.checked)}
                  />
                  <span>Save search & view history</span>
                </label>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  className="rounded-xl px-4 py-2 text-xs font-medium"
                  style={{ backgroundColor: "var(--fb-primary)", color: "var(--fb-on-primary)" }}
                >
                  Save changes
                </button>
                {status && <span className="text-xs">{status}</span>}
              </div>
            </form>

            <section
              className="space-y-3 rounded-3xl border p-6"
              style={{
                backgroundColor: "var(--fb-surface)",
                borderColor: "var(--fb-elevated-surface)"
              }}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">Active Sessions</h2>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="rounded-xl border px-3 py-1.5 text-xs font-medium"
                  style={{ borderColor: "var(--fb-elevated-surface)" }}
                >
                  Sign out
                </button>
              </div>

              <div className="space-y-2">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-3 rounded-2xl p-3 text-xs"
                    style={{ backgroundColor: "var(--fb-surface-container)" }}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {s.userAgent || "Browser session"} {s.current ? "(Current)" : ""}
                      </p>
                      <p style={{ color: "var(--fb-text-secondary)" }}>Created {s.createdAt.slice(0, 10)}</p>
                    </div>
                    {!s.current && (
                      <button
                        type="button"
                        onClick={() => void revokeSession(s.id)}
                        className="rounded-lg border px-2.5 py-1 text-xs"
                        style={{ borderColor: "var(--fb-elevated-surface)" }}
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>

            <section
              className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border p-6"
              style={{
                backgroundColor: "var(--fb-surface)",
                borderColor: "var(--fb-elevated-surface)"
              }}
            >
              <div>
                <h2 className="text-base font-semibold">Privacy & Data</h2>
                <p className="text-xs" style={{ color: "var(--fb-text-secondary)" }}>
                  Export your account profile, settings, and likes as JSON.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void exportMyData()}
                className="rounded-xl border px-4 py-2 text-xs font-medium"
                style={{ borderColor: "var(--fb-elevated-surface)" }}
              >
                Export data
              </button>
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
