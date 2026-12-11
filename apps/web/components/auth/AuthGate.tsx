"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useAuth } from "@/components/auth/AuthProvider";

interface AuthGateProps {
  children: ReactNode;
  message?: string;
}

export function AuthGate({ children, message }: AuthGateProps) {
  const locale = useLocale();
  const tCommon = useTranslations("common");
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div
        className="h-48 animate-pulse rounded-3xl"
        style={{ backgroundColor: "var(--fb-surface-container)" }}
      />
    );
  }

  if (!user) {
    return (
      <div
        className="rounded-3xl border p-8 text-center"
        style={{
          backgroundColor: "var(--fb-surface-container)",
          borderColor: "var(--fb-elevated-surface)"
        }}
      >
        <Lock className="mx-auto mb-3 h-7 w-7 opacity-75" style={{ color: "var(--fb-primary)" }} />
        <p className="text-sm font-medium">{message || tCommon("authRequired")}</p>
        <Link
          href={`/${locale}/login`}
          className="mt-4 inline-block rounded-xl px-4 py-2 text-xs font-medium transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98]"
          style={{ backgroundColor: "var(--fb-primary)", color: "var(--fb-on-primary)" }}
        >
          {tCommon("signIn")}
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}
