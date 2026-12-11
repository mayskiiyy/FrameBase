"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";

interface PaginationProps {
  currentPage: number;
  knownPages: number;
  hasMore: boolean;
  isFetching: boolean;
  error: boolean;
  onPageChange: (page: number) => void;
  onRetry: () => void;
}

function buildPageList(current: number, total: number): Array<number | "ellipsis"> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p++) {
    pages.push(p);
  }
  if (end < total - 1) pages.push("ellipsis");
  pages.push(total);
  return pages;
}

export function Pagination({
  currentPage,
  knownPages,
  hasMore,
  isFetching,
  error,
  onPageChange,
  onRetry
}: PaginationProps) {
  const t = useTranslations("gallery");

  if (error) {
    return (
      <div className="py-8 text-center">
        <button
          type="button"
          onClick={onRetry}
          className="rounded-xl px-5 py-2.5 text-sm font-medium"
          style={{
            backgroundColor: "var(--fb-primary-container)",
            color: "var(--fb-on-primary-container)"
          }}
        >
          {t("retry")}
        </button>
      </div>
    );
  }

  const canGoPrev = currentPage > 1 && !isFetching;
  const canGoNext = (hasMore || currentPage < knownPages) && !isFetching;
  const pages = buildPageList(currentPage, knownPages);

  return (
    <nav
      aria-label={t("paginationLabel")}
      className="flex flex-wrap items-center justify-center gap-2 py-8"
    >
      <button
        type="button"
        disabled={!canGoPrev}
        onClick={() => onPageChange(currentPage - 1)}
        className="inline-flex h-9 items-center gap-1 rounded-xl border px-3 text-xs font-medium transition-colors duration-150 hover:bg-[var(--fb-surface-container)] disabled:cursor-not-allowed disabled:opacity-45"
        style={{
          backgroundColor: "var(--fb-surface)",
          borderColor: "var(--fb-elevated-surface)",
          color: "var(--fb-text-primary)"
        }}
      >
        <ChevronLeft className="h-4 w-4" />
        <span>{t("prevPage")}</span>
      </button>

      <div className="flex items-center gap-1">
        {pages.map((entry, idx) =>
          entry === "ellipsis" ? (
            <span
              key={`ellipsis-${idx}`}
              className="px-2 text-xs"
              style={{ color: "var(--fb-text-secondary)" }}
            >
              …
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              disabled={isFetching || entry === currentPage}
              onClick={() => onPageChange(entry)}
              aria-current={entry === currentPage ? "page" : undefined}
              className="flex h-9 min-w-[36px] items-center justify-center rounded-xl border px-2.5 text-xs font-medium transition-colors duration-150 hover:bg-[var(--fb-surface-container)] disabled:cursor-default"
              style={{
                backgroundColor:
                  entry === currentPage ? "var(--fb-primary)" : "var(--fb-surface)",
                borderColor:
                  entry === currentPage ? "var(--fb-primary)" : "var(--fb-elevated-surface)",
                color:
                  entry === currentPage ? "var(--fb-on-primary)" : "var(--fb-text-primary)"
              }}
            >
              {entry}
            </button>
          )
        )}
      </div>

      <button
        type="button"
        disabled={!canGoNext}
        onClick={() => onPageChange(currentPage + 1)}
        className="inline-flex h-9 items-center gap-1 rounded-xl border px-3 text-xs font-medium transition-colors duration-150 hover:bg-[var(--fb-surface-container)] disabled:cursor-not-allowed disabled:opacity-45"
        style={{
          backgroundColor: "var(--fb-surface)",
          borderColor: "var(--fb-elevated-surface)",
          color: "var(--fb-text-primary)"
        }}
      >
        <span>{t("nextPage")}</span>
        <ChevronRight className="h-4 w-4" />
      </button>
    </nav>
  );
}
