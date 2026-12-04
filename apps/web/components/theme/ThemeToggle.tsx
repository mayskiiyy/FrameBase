"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import type { ThemeMode } from "@framebase/shared-types";

export function ThemeToggle() {
  const [mode, setMode] = useState<ThemeMode>("system");

  useEffect(() => {
    const stored = localStorage.getItem("fb-theme");
    if (stored === "light" || stored === "dark" || stored === "system") {
      setMode(stored);
    }
  }, []);

  function applyTheme(next: ThemeMode) {
    setMode(next);
    localStorage.setItem("fb-theme", next);
    const isDark =
      next === "dark" ||
      (next === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", isDark);
  }

  return (
    <div
      className="inline-flex items-center gap-1 rounded-full p-1"
      style={{ backgroundColor: "var(--fb-surface-container)" }}
    >
      {(
        [
          { id: "light", Icon: Sun, label: "Light" },
          { id: "dark", Icon: Moon, label: "Dark" },
          { id: "system", Icon: Monitor, label: "System" }
        ] as const
      ).map(({ id, Icon, label }) => {
        const active = mode === id;
        return (
          <button
            key={id}
            type="button"
            aria-label={label}
            onClick={() => applyTheme(id)}
            className="flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-150"
            style={{
              backgroundColor: active ? "var(--fb-primary)" : "transparent",
              color: active ? "var(--fb-on-primary)" : "var(--fb-text-secondary)"
            }}
          >
            <Icon className="h-4 w-4" />
          </button>
        );
      })}
    </div>
  );
}
