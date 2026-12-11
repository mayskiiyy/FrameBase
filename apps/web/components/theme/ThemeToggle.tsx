"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useAuth } from "@/components/auth/AuthProvider";

function resolveStoredTheme(): "light" | "dark" {
  if (typeof window === "undefined") return "dark";
  const stored = localStorage.getItem("fb-theme");
  if (stored === "light" || stored === "dark") {
    return stored;
  }
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const initial = prefersDark ? "dark" : "light";
  localStorage.setItem("fb-theme", initial);
  return initial;
}

export function ThemeToggle() {
  const t = useTranslations("theme");
  const locale = useLocale();
  const { user, apiFetch } = useAuth();
  const [theme, setTheme] = useState<"light" | "dark">("dark");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const resolved = resolveStoredTheme();
    setTheme(resolved);
    document.documentElement.classList.toggle("dark", resolved === "dark");
    setMounted(true);
  }, [locale]);

  function applyTheme(next: "light" | "dark") {
    setTheme(next);
    localStorage.setItem("fb-theme", next);
    document.documentElement.classList.toggle("dark", next === "dark");
    if (user) {
      void apiFetch("/api/v1/me/settings", {
        method: "PATCH",
        body: JSON.stringify({ theme: next })
      });
    }
  }

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const doc = document as Document & {
      startViewTransition?: (callback: () => void) => { finished: Promise<void> };
    };

    if (!prefersReducedMotion && typeof doc.startViewTransition === "function") {
      doc.startViewTransition(() => {
        applyTheme(next);
      });
      return;
    }

    document.documentElement.classList.add("fb-theme-transitioning");
    applyTheme(next);
    window.setTimeout(() => {
      document.documentElement.classList.remove("fb-theme-transitioning");
    }, 220);
  }

  const label = theme === "dark" ? t("switchToLight") : t("switchToDark");

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className="group flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-all duration-150 hover:border-[var(--fb-outline)] hover:bg-[var(--fb-surface-container)] active:scale-[0.95]"
      style={{
        backgroundColor: "var(--fb-surface)",
        borderColor: "var(--fb-elevated-surface)",
        color: "var(--fb-text-primary)"
      }}
    >
      {mounted ? (
        theme === "dark" ? (
          <Sun
            className="h-4 w-4 transition-transform duration-300 group-hover:rotate-45 group-hover:scale-110"
            style={{ color: "var(--fb-brand-accent)" }}
          />
        ) : (
          <Moon className="h-4 w-4 transition-transform duration-300 group-hover:-rotate-12 group-hover:scale-110" />
        )
      ) : (
        <span className="h-4 w-4" />
      )}
    </button>
  );
}
