"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export interface CustomSelectOption {
  value: string;
  label: string;
}

interface CustomSelectProps {
  ariaLabel: string;
  value: string;
  options: CustomSelectOption[];
  onChange: (value: string) => void;
  className?: string;
}

export function CustomSelect({
  ariaLabel,
  value,
  options,
  onChange,
  className = ""
}: CustomSelectProps) {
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

  const selected = options.find((opt) => opt.value === value) ?? options[0];

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-medium transition-all duration-150 hover:border-[var(--fb-outline)] hover:bg-[var(--fb-surface-container)] active:scale-[0.98]"
        style={{
          backgroundColor: value ? "var(--fb-primary-container)" : "var(--fb-surface)",
          borderColor: open ? "var(--fb-primary)" : "var(--fb-elevated-surface)",
          color: value ? "var(--fb-on-primary-container)" : "var(--fb-text-primary)"
        }}
      >
        <span className="truncate">{selected?.label}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="fb-dropdown-enter absolute left-0 z-50 mt-1.5 min-w-[180px] overflow-hidden rounded-2xl border p-1.5 shadow-xl backdrop-blur-xl"
          style={{
            backgroundColor: "color-mix(in srgb, var(--fb-surface) 95%, transparent)",
            borderColor: "var(--fb-elevated-surface)"
          }}
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value || "__all"}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-colors duration-150 hover:bg-[var(--fb-surface-container)]"
                style={{
                  backgroundColor: active ? "var(--fb-primary-container)" : undefined,
                  color: active ? "var(--fb-on-primary-container)" : "var(--fb-text-primary)"
                }}
              >
                <span className="truncate">{opt.label}</span>
                {active && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
