"use client";

import { useLocale } from "next-intl";
import { usePathname, useRouter } from "next/navigation";

const LOCALES = ["en", "ru", "uk", "pl"] as const;

export function LocaleSwitcher() {
  const current = useLocale();
  const router = useRouter();
  const pathname = usePathname();

  function handleChange(nextLocale: string) {
    const segments = pathname.split("/");
    if (segments.length > 1 && LOCALES.includes(segments[1] as (typeof LOCALES)[number])) {
      segments[1] = nextLocale;
    } else {
      segments.splice(1, 0, nextLocale);
    }
    router.push(segments.join("/") || `/${nextLocale}`);
  }

  return (
    <select
      aria-label="Language"
      value={current}
      onChange={(e) => handleChange(e.target.value)}
      className="h-9 rounded-xl border px-2.5 text-xs font-medium outline-none"
      style={{
        backgroundColor: "var(--fb-surface-container)",
        borderColor: "var(--fb-elevated-surface)",
        color: "var(--fb-text-primary)"
      }}
    >
      <option value="en">EN</option>
      <option value="ru">RU</option>
      <option value="uk">UK</option>
      <option value="pl">PL</option>
    </select>
  );
}
