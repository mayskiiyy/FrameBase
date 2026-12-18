"use client";

import { useState } from "react";
import { LayoutGrid, Rows3, Columns3, SlidersHorizontal, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { GalleryMode } from "@framebase/shared-types";
import { CustomSelect } from "@/components/ui/CustomSelect";

export interface ActiveFilters {
  orientation: string;
  commercial: string;
  provider: string;
  safeSearch: boolean;
}

interface FilterBarProps {
  filters: ActiveFilters;
  mode: GalleryMode;
  onFiltersChange: (next: ActiveFilters) => void;
  onModeChange: (next: GalleryMode) => void;
}

const SOURCES = [
  { id: "", labelKey: "allSources" },
  { id: "native", label: "Framebase" },
  { id: "openverse", label: "Openverse" },
  { id: "wikimedia", label: "Wikimedia" },
  { id: "nasa", label: "NASA" },
  { id: "artic", label: "Art Institute" },
  { id: "met", label: "The Met" },
  { id: "cleveland", label: "Cleveland" },
  { id: "unsplash", label: "Unsplash" }
];

export function FilterBar({
  filters,
  mode,
  onFiltersChange,
  onModeChange
}: FilterBarProps) {
  const tSearch = useTranslations("search");
  const tGallery = useTranslations("gallery");
  const [sheetOpen, setSheetOpen] = useState(false);

  const orientationOptions = [
    { value: "", label: tSearch("allOrientations") },
    { value: "landscape", label: tSearch("landscape") },
    { value: "portrait", label: tSearch("portrait") },
    { value: "square", label: tSearch("square") }
  ];

  const sourceOptions = SOURCES.map((s) => ({
    value: s.id,
    label: s.labelKey ? tSearch(s.labelKey) : (s.label ?? s.id)
  }));

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      <CustomSelect
        ariaLabel={tSearch("orientation")}
        value={filters.orientation}
        options={orientationOptions}
        onChange={(value) => onFiltersChange({ ...filters, orientation: value })}
      />

      <CustomSelect
        ariaLabel={tSearch("allSources")}
        value={filters.provider}
        options={sourceOptions}
        onChange={(value) => onFiltersChange({ ...filters, provider: value })}
      />

      <button
        type="button"
        onClick={() =>
          onFiltersChange({
            ...filters,
            commercial: filters.commercial === "allowed" ? "" : "allowed"
          })
        }
        className="h-9 rounded-xl border px-3 text-xs font-medium transition-all duration-150 hover:border-[var(--fb-outline)] hover:bg-[var(--fb-surface-container)] active:scale-[0.98]"
        style={{
          backgroundColor:
            filters.commercial === "allowed" ? "var(--fb-primary-container)" : "var(--fb-surface)",
          borderColor:
            filters.commercial === "allowed" ? "var(--fb-primary)" : "var(--fb-elevated-surface)",
          color:
            filters.commercial === "allowed"
              ? "var(--fb-on-primary-container)"
              : "var(--fb-text-primary)"
        }}
      >
        {tSearch("commercialOnly")}
      </button>

      <button
        type="button"
        onClick={() => onFiltersChange({ ...filters, safeSearch: !filters.safeSearch })}
        className="h-9 rounded-xl border px-3 text-xs font-medium transition-all duration-150 hover:border-[var(--fb-outline)] hover:bg-[var(--fb-surface-container)] active:scale-[0.98]"
        style={{
          backgroundColor: filters.safeSearch ? "var(--fb-primary-container)" : "var(--fb-surface)",
          borderColor: filters.safeSearch ? "var(--fb-primary)" : "var(--fb-elevated-surface)",
          color: filters.safeSearch ? "var(--fb-on-primary-container)" : "var(--fb-text-secondary)"
        }}
      >
        {tSearch("safeSearch")}
      </button>
    </div>
  );

  return (
    <div className="flex items-center justify-between gap-3 py-3">
      <div className="hidden md:block">{controls}</div>

      <button
        type="button"
        onClick={() => setSheetOpen(true)}
        className="inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-medium md:hidden"
        style={{
          backgroundColor: "var(--fb-surface)",
          borderColor: "var(--fb-elevated-surface)"
        }}
      >
        <SlidersHorizontal className="h-3.5 w-3.5" />
        <span>{tSearch("filters")}</span>
      </button>

      <div
        className="inline-flex items-center gap-1 rounded-xl p-1"
        style={{ backgroundColor: "var(--fb-surface-container)" }}
      >
        {(
          [
            { id: "masonry", Icon: Columns3, label: tGallery("masonry") },
            { id: "justified", Icon: Rows3, label: tGallery("justified") },
            { id: "grid", Icon: LayoutGrid, label: tGallery("grid") }
          ] as const
        ).map(({ id, Icon, label }) => {
          const active = mode === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onModeChange(id)}
              aria-label={label}
              title={label}
              className="flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-all duration-150 hover:text-[var(--fb-text-primary)] active:scale-[0.97]"
              style={{
                backgroundColor: active ? "var(--fb-surface)" : "transparent",
                color: active ? "var(--fb-text-primary)" : "var(--fb-text-secondary)",
                boxShadow: active ? "0 1px 3px rgba(0, 0, 0, 0.12)" : "none"
              }}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{label}</span>
            </button>
          );
        })}
      </div>

      {sheetOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/50 md:hidden">
          <div
            className="w-full rounded-t-3xl p-5"
            style={{ backgroundColor: "var(--fb-surface)" }}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold">{tSearch("filters")}</h3>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full"
                style={{ backgroundColor: "var(--fb-surface-container)" }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {controls}
          </div>
        </div>
      )}
    </div>
  );
}
