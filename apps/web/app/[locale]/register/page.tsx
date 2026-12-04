"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/navigation/AppShell";
import { useAuth, type SessionUser } from "@/components/auth/AuthProvider";

export default function RegisterPage() {
  const locale = useLocale();
  const router = useRouter();
  const { setSessionState } = useAuth();
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, username, displayName, password })
      });
      const data = (await res.json()) as {
        user?: SessionUser;
        csrfToken?: string;
        error?: { message?: string };
      };
      if (!res.ok || !data.user) {
        setError(data.error?.message || "Registration failed");
        return;
      }
      setSessionState(data.user, data.csrfToken || null);
      router.push(`/${locale}/@${data.user.username}`);
    } catch {
      setError("Network error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-md py-8">
        <div
          className="rounded-3xl border p-6"
          style={{
            backgroundColor: "var(--fb-surface)",
            borderColor: "var(--fb-elevated-surface)"
          }}
        >
          <h1 className="text-2xl font-semibold">Create account</h1>
          <p className="mt-1 text-xs" style={{ color: "var(--fb-text-secondary)" }}>
            Join Framebase to follow photographers, save synced collections, and publish photos.
          </p>

          <form onSubmit={onSubmit} className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none"
                style={{
                  backgroundColor: "var(--fb-surface-container)",
                  borderColor: "var(--fb-elevated-surface)"
                }}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Username</label>
              <input
                type="text"
                required
                pattern="[a-z0-9_]{3,30}"
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase())}
                placeholder="alice_photo"
                className="w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none"
                style={{
                  backgroundColor: "var(--fb-surface-container)",
                  borderColor: "var(--fb-elevated-surface)"
                }}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Display name</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none"
                style={{
                  backgroundColor: "var(--fb-surface-container)",
                  borderColor: "var(--fb-elevated-surface)"
                }}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Password (min 8 chars)</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none"
                style={{
                  backgroundColor: "var(--fb-surface-container)",
                  borderColor: "var(--fb-elevated-surface)"
                }}
              />
            </div>

            {error && (
              <p className="text-xs font-medium" style={{ color: "var(--fb-error)" }}>
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl py-2.5 text-sm font-medium disabled:opacity-60"
              style={{
                backgroundColor: "var(--fb-primary)",
                color: "var(--fb-on-primary)"
              }}
            >
              {submitting ? "Creating account..." : "Create account"}
            </button>
          </form>

          <p className="mt-4 text-center text-xs" style={{ color: "var(--fb-text-secondary)" }}>
            Already have an account?{" "}
            <Link href={`/${locale}/login`} className="font-medium underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </AppShell>
  );
}
