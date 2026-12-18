"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import { Check, ChevronDown, Globe } from "lucide-react";

const LOCALES = [
  { code: "en", short: "EN", native: "English" },
  { code: "ru", short: "RU", native: "Русский" },
  { code: "uk", short: "UK", native: "Українська" },
  { code: "pl", short: "PL", native: "Polski" }
] as const;

export function LocaleSwitcher() {
  const current = useLocale();
  const t = useTranslations("nav");
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onPointerDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  function handleChange(nextLocale: string) {
    setOpen(false);
    if (nextLocale === current) return;
    const segments = pathname.split("/");
    if (segments.length > 1 && LOCALES.some((l) => l.code === segments[1])) {
      segments[1] = nextLocale;
    } else {
      segments.splice(1, 0, nextLocale);
    }
    const nextPath = segments.join("/") || `/${nextLocale}`;
    const search = typeof window !== "undefined" ? window.location.search : "";
    router.push(`${nextPath}${search}`);
  }

  const activeItem = LOCALES.find((l) => l.code === current) ?? LOCALES[0];

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label={`${activeItem.short} — ${t("language")}`}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition-colors duration-150 hover:border-[var(--fb-outline)] hover:bg-[var(--fb-surface-container)] active:scale-[0.98]"
        style={{
          backgroundColor: "var(--fb-surface)",
          borderColor: open ? "var(--fb-primary)" : "var(--fb-elevated-surface)",
          color: "var(--fb-text-primary)"
        }}
      >
        <Globe className="h-3.5 w-3.5" style={{ color: "var(--fb-text-secondary)" }} />
        <span>{activeItem.short}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          style={{ color: "var(--fb-text-secondary)" }}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t("language")}
          className="fb-dropdown-enter absolute right-0 z-50 mt-1.5 w-44 overflow-hidden rounded-2xl border p-1.5 shadow-xl backdrop-blur-xl"
          style={{
            backgroundColor: "color-mix(in srgb, var(--fb-surface) 95%, transparent)",
            borderColor: "var(--fb-elevated-surface)"
          }}
        >
          {LOCALES.map((item) => {
            const active = item.code === current;
            return (
              <button
                key={item.code}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => handleChange(item.code)}
                className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition-colors duration-150 hover:bg-[var(--fb-surface-container)]"
                style={{
                  backgroundColor: active ? "var(--fb-primary-container)" : undefined,
                  color: active ? "var(--fb-on-primary-container)" : "var(--fb-text-primary)"
                }}
              >
                <span className="flex items-center gap-2">
                  <span className="w-5 font-semibold tracking-wide opacity-80">{item.short}</span>
                  <span className="font-medium">{item.native}</span>
                </span>
                {active && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
