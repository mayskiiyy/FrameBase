"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { AppShell } from "@/components/navigation/AppShell";
import { useAuth, type SessionUser } from "@/components/auth/AuthProvider";
import { FramebaseLogo } from "@/components/brand/FramebaseLogo";

function VerifyEmailContent() {
  const locale = useLocale();
  const t = useTranslations("auth");
  const searchParams = useSearchParams();
  const { setSessionState } = useAuth();
  const token = searchParams.get("token") || "";

  const [status, setStatus] = useState<"loading" | "success" | "error">(
    token ? "loading" : "error"
  );
  const [message, setMessage] = useState(token ? "" : t("verifyMissingToken"));
  const [username, setUsername] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;

    async function verify() {
      try {
        const res = await fetch("/api/v1/auth/verify-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token })
        });
        const data = (await res.json()) as {
          verified?: boolean;
          user?: SessionUser;
          csrfToken?: string;
          error?: { message?: string };
        };
        if (!active) return;
        if (!res.ok || !data.verified) {
          setStatus("error");
          setMessage(data.error?.message || t("verifyInvalid"));
          return;
        }
        if (data.user) {
          setSessionState(data.user, data.csrfToken || null);
          setUsername(data.user.username);
        }
        setStatus("success");
      } catch {
        if (!active) return;
        setStatus("error");
        setMessage(t("networkError"));
      }
    }

    void verify();
    return () => {
      active = false;
    };
  }, [token, setSessionState, t]);

  return (
    <div className="mx-auto flex min-h-[calc(100vh-10rem)] max-w-md items-center py-6">
      <div
        className="w-full rounded-3xl border p-7 text-center shadow-sm"
        style={{
          backgroundColor: "var(--fb-surface)",
          borderColor: "var(--fb-elevated-surface)"
        }}
      >
        <div className="mx-auto mb-4 flex justify-center">
          <FramebaseLogo size={44} />
        </div>
        <h1 className="text-xl font-semibold tracking-tight">{t("verifyTitle")}</h1>

        {status === "loading" && (
          <div className="mt-5 flex flex-col items-center gap-3">
            <Loader2 className="h-6 w-6 animate-spin" style={{ color: "var(--fb-primary)" }} />
            <p className="text-xs" style={{ color: "var(--fb-text-secondary)" }}>
              {t("verifying")}
            </p>
          </div>
        )}

        {status === "success" && (
          <div className="mt-5 space-y-4">
            <CheckCircle2 className="mx-auto h-8 w-8" style={{ color: "var(--fb-primary)" }} />
            <p className="text-xs leading-relaxed" style={{ color: "var(--fb-text-secondary)" }}>
              {t("verifySuccess")}
            </p>
            <Link
              href={username ? `/${locale}/@${username}` : `/${locale}`}
              className="inline-block w-full rounded-xl py-2.5 text-sm font-semibold transition-opacity hover:opacity-95"
              style={{
                backgroundColor: "var(--fb-primary)",
                color: "var(--fb-on-primary)"
              }}
            >
              {t("verifyContinue")}
            </Link>
          </div>
        )}

        {status === "error" && (
          <div className="mt-5 space-y-4">
            <AlertCircle className="mx-auto h-8 w-8" style={{ color: "var(--fb-error)" }} />
            <p className="text-xs leading-relaxed" style={{ color: "var(--fb-error)" }}>
              {message || t("verifyInvalid")}
            </p>
            <Link
              href={`/${locale}/login`}
              className="inline-block w-full rounded-xl border py-2.5 text-xs font-semibold transition-opacity hover:opacity-90"
              style={{
                backgroundColor: "var(--fb-surface-container)",
                borderColor: "var(--fb-elevated-surface)"
              }}
            >
              {t("backToSignIn")}
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <AppShell>
      <Suspense fallback={null}>
        <VerifyEmailContent />
      </Suspense>
    </AppShell>
  );
}
