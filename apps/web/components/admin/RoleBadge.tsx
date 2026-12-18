"use client";

import { Crown, Shield, ShieldCheck, User } from "lucide-react";
import { useTranslations } from "next-intl";

interface RoleBadgeProps {
  role: string;
}

export function RoleBadge({ role }: RoleBadgeProps) {
  const t = useTranslations("admin");

  if (role === "root") {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
        style={{
          backgroundColor: "var(--fb-primary)",
          color: "var(--fb-on-primary)"
        }}
      >
        <Crown className="h-3 w-3" />
        <span>{t("roleRoot")}</span>
      </span>
    );
  }

  if (role === "admin") {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
        style={{
          backgroundColor: "var(--fb-primary-container)",
          color: "var(--fb-on-primary-container)"
        }}
      >
        <ShieldCheck className="h-3 w-3" />
        <span>{t("roleAdmin")}</span>
      </span>
    );
  }

  if (role === "moderator") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
        <Shield className="h-3 w-3" />
        <span>{t("roleModerator")}</span>
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium"
      style={{
        backgroundColor: "var(--fb-surface-container)",
        color: "var(--fb-text-secondary)"
      }}
    >
      <User className="h-3 w-3" />
      <span>{t("roleUser")}</span>
    </span>
  );
}
