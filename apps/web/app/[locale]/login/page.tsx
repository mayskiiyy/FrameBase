"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/navigation/AppShell";
import { useAuth, type SessionUser } from "@/components/auth/AuthProvider";
import { TurnstileWidget } from "@/components/auth/TurnstileWidget";
import { useAuthConfig } from "@/components/auth/useAuthConfig";
import { FramebaseLogo } from "@/components/brand/FramebaseLogo";

export default function LoginPage() {
  const locale = useLocale();
  const t = useTranslations("auth");
  const router = useRouter();
  const { setSessionState } = useAuth();
  const { data: authConfig } = useAuthConfig();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [error, setError] = useState("");
  const [needsVerification, setNeedsVerification] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendDone, setResendDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const turnstileRequired = Boolean(authConfig?.turnstileEnabled && authConfig?.turnstileSiteKey);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNeedsVerification(false);
    setResendDone(false);
    if (turnstileRequired && !turnstileToken) {
      setError(t("turnstileRequired"));
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password, turnstileToken })
      });
      const data = (await res.json()) as {
        user?: SessionUser;
        csrfToken?: string;
        error?: { code?: string; message?: string };
      };
      if (!res.ok || !data.user) {
        if (data.error?.code === "turnstile_failed") {
          setError(t("turnstileFailed"));
        } else if (data.error?.code === "email_not_verified") {
          setError(t("emailNotVerified"));
          setNeedsVerification(true);
        } else if (data.error?.code === "invalid_credentials") {
          setError(t("invalidCredentials"));
        } else {
          setError(data.error?.message || t("invalidCredentials"));
        }
        if (turnstileRequired) {
          setTurnstileReset((n) => n + 1);
        }
        return;
      }
      setSessionState(data.user, data.csrfToken || null);
      router.push(`/${locale}/@${data.user.username}`);
    } catch {
      setError(t("networkError"));
      if (turnstileRequired) {
        setTurnstileReset((n) => n + 1);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    if (!identifier.trim() || resending) return;
    setResending(true);
    setResendDone(false);
    try {
      const res = await fetch("/api/v1/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: identifier.trim(), locale })
      });
      if (res.ok) {
        setResendDone(true);
      }
    } finally {
      setResending(false);
    }
  }

  return (
    <AppShell>
      <div className="mx-auto flex min-h-[calc(100vh-10rem)] max-w-md items-center py-6">
        <div
          className="w-full rounded-3xl border p-7 shadow-sm"
          style={{
            backgroundColor: "var(--fb-surface)",
            borderColor: "var(--fb-elevated-surface)"
          }}
        >
          <div className="flex items-center gap-3">
            <FramebaseLogo size={40} />
            <div>
              <h1 className="text-xl font-semibold tracking-tight">{t("signInTitle")}</h1>
              <p className="text-xs" style={{ color: "var(--fb-text-secondary)" }}>
                {t("signInSubtitle")}
              </p>
            </div>
          </div>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium">{t("identifierLabel")}</label>
              <input
                type="text"
                required
                autoComplete="username"
                placeholder={t("identifierPlaceholder")}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="fb-input"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium">{t("passwordLabel")}</label>
              <input
                type="password"
                required
                autoComplete="current-password"
                placeholder={t("passwordPlaceholder")}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="fb-input"
              />
            </div>

            {turnstileRequired && authConfig?.turnstileSiteKey && (
              <div className="pt-1">
                <TurnstileWidget
                  siteKey={authConfig.turnstileSiteKey}
                  action="login"
                  resetCounter={turnstileReset}
                  onToken={setTurnstileToken}
                />
              </div>
            )}

            {error && (
              <div
                className="space-y-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium"
                style={{
                  borderColor: "color-mix(in srgb, var(--fb-error) 40%, transparent)",
                  backgroundColor: "color-mix(in srgb, var(--fb-error) 10%, transparent)",
                  color: "var(--fb-error)"
                }}
              >
                <p>{error}</p>
                {needsVerification && (
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={resending}
                    className="underline underline-offset-4"
                  >
                    {resending ? t("resending") : t("resendButton")}
                  </button>
                )}
              </div>
            )}

            {resendDone && (
              <p className="text-xs font-medium" style={{ color: "var(--fb-primary)" }}>
                {t("resendSent")}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || (turnstileRequired && !turnstileToken)}
              className="w-full rounded-xl py-2.5 text-sm font-semibold transition-opacity duration-150 hover:opacity-95 disabled:opacity-50"
              style={{
                backgroundColor: "var(--fb-primary)",
                color: "var(--fb-on-primary)"
              }}
            >
              {submitting ? t("signingIn") : t("signInButton")}
            </button>
          </form>

          <p className="mt-5 text-center text-xs" style={{ color: "var(--fb-text-secondary)" }}>
            {t("noAccount")}{" "}
            <Link
              href={`/${locale}/register`}
              className="font-semibold underline underline-offset-4"
              style={{ color: "var(--fb-primary)" }}
            >
              {t("createAccountLink")}
            </Link>
          </p>
        </div>
      </div>
    </AppShell>
  );
}
