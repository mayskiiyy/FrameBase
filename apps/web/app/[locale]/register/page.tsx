"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { MailCheck } from "lucide-react";
import { AppShell } from "@/components/navigation/AppShell";
import { useAuth, type SessionUser } from "@/components/auth/AuthProvider";
import { TurnstileWidget } from "@/components/auth/TurnstileWidget";
import { useAuthConfig } from "@/components/auth/useAuthConfig";
import { FramebaseLogo } from "@/components/brand/FramebaseLogo";

export default function RegisterPage() {
  const locale = useLocale();
  const t = useTranslations("auth");
  const router = useRouter();
  const { setSessionState } = useAuth();
  const { data: authConfig } = useAuthConfig();

  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [verificationEmail, setVerificationEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resendDone, setResendDone] = useState(false);

  const turnstileRequired = Boolean(authConfig?.turnstileEnabled && authConfig?.turnstileSiteKey);
  const registrationDisabled = authConfig?.registrationEnabled === false;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (turnstileRequired && !turnstileToken) {
      setError(t("turnstileRequired"));
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, username, displayName, password, locale, turnstileToken })
      });
      const data = (await res.json()) as {
        user?: SessionUser;
        csrfToken?: string;
        verificationRequired?: boolean;
        email?: string;
        error?: { code?: string; message?: string };
      };
      if (!res.ok) {
        if (data.error?.code === "turnstile_failed") {
          setError(t("turnstileFailed"));
        } else if (data.error?.code === "registration_disabled") {
          setError(t("registrationDisabled"));
        } else {
          setError(data.error?.message || t("registrationFailed"));
        }
        if (turnstileRequired) {
          setTurnstileReset((n) => n + 1);
        }
        return;
      }
      if (data.verificationRequired) {
        setVerificationEmail(data.email || email);
        return;
      }
      if (!data.user) {
        setError(t("registrationFailed"));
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
    if (!verificationEmail || resending) return;
    setResending(true);
    setResendDone(false);
    try {
      const res = await fetch("/api/v1/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: verificationEmail, locale })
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
          {verificationEmail ? (
            <div className="space-y-4 text-center">
              <div
                className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
                style={{
                  backgroundColor: "var(--fb-primary-container)",
                  color: "var(--fb-on-primary-container)"
                }}
              >
                <MailCheck className="h-6 w-6" />
              </div>
              <h1 className="text-xl font-semibold tracking-tight">{t("checkEmailTitle")}</h1>
              <p className="text-xs leading-relaxed" style={{ color: "var(--fb-text-secondary)" }}>
                {t("checkEmailSubtitle", { email: verificationEmail })}
              </p>
              {resendDone && (
                <p className="text-xs font-medium" style={{ color: "var(--fb-primary)" }}>
                  {t("resendSent")}
                </p>
              )}
              <button
                type="button"
                onClick={handleResend}
                disabled={resending}
                className="w-full rounded-xl border py-2.5 text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-50"
                style={{
                  backgroundColor: "var(--fb-surface-container)",
                  borderColor: "var(--fb-elevated-surface)"
                }}
              >
                {resending ? t("resending") : t("resendButton")}
              </button>
              <Link
                href={`/${locale}/login`}
                className="block pt-1 text-xs font-semibold underline underline-offset-4"
                style={{ color: "var(--fb-primary)" }}
              >
                {t("backToSignIn")}
              </Link>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3">
                <FramebaseLogo size={40} />
                <div>
                  <h1 className="text-xl font-semibold tracking-tight">{t("registerTitle")}</h1>
                  <p className="text-xs" style={{ color: "var(--fb-text-secondary)" }}>
                    {t("registerSubtitle")}
                  </p>
                </div>
              </div>

              {registrationDisabled ? (
                <div
                  className="mt-6 rounded-2xl border p-4 text-xs"
                  style={{
                    borderColor: "var(--fb-elevated-surface)",
                    backgroundColor: "var(--fb-surface-container)",
                    color: "var(--fb-text-secondary)"
                  }}
                >
                  {t("registrationDisabled")}
                </div>
              ) : (
                <form onSubmit={onSubmit} className="mt-6 space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium">{t("emailLabel")}</label>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      placeholder={t("emailPlaceholder")}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="fb-input"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium">{t("usernameLabel")}</label>
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      pattern="[a-z0-9_]{3,30}"
                      value={username}
                      onChange={(e) => setUsername(e.target.value.toLowerCase())}
                      placeholder={t("usernamePlaceholder")}
                      className="fb-input"
                    />
                    <p className="mt-1 text-[11px]" style={{ color: "var(--fb-text-secondary)" }}>
                      {t("usernameHint")}
                    </p>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium">{t("displayNameLabel")}</label>
                    <input
                      type="text"
                      autoComplete="name"
                      placeholder={t("displayNamePlaceholder")}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="fb-input"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium">{t("passwordMinLabel")}</label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      autoComplete="new-password"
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
                        action="register"
                        resetCounter={turnstileReset}
                        onToken={setTurnstileToken}
                      />
                    </div>
                  )}

                  {error && (
                    <div
                      className="rounded-xl border px-3.5 py-2.5 text-xs font-medium"
                      style={{
                        borderColor: "color-mix(in srgb, var(--fb-error) 40%, transparent)",
                        backgroundColor: "color-mix(in srgb, var(--fb-error) 10%, transparent)",
                        color: "var(--fb-error)"
                      }}
                    >
                      {error}
                    </div>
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
                    {submitting ? t("creatingAccount") : t("createAccountButton")}
                  </button>
                </form>
              )}

              <p className="mt-5 text-center text-xs" style={{ color: "var(--fb-text-secondary)" }}>
                {t("haveAccount")}{" "}
                <Link
                  href={`/${locale}/login`}
                  className="font-semibold underline underline-offset-4"
                  style={{ color: "var(--fb-primary)" }}
                >
                  {t("signInLink")}
                </Link>
              </p>
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}
