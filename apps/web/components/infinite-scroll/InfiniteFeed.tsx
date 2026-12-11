"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";

interface InfiniteFeedProps {
  hasMore: boolean;
  isFetchingMore: boolean;
  error: boolean;
  onLoadMore: () => void;
  onRetry: () => void;
}

export function InfiniteFeed({
  hasMore,
  isFetchingMore,
  error,
  onLoadMore,
  onRetry
}: InfiniteFeedProps) {
  const t = useTranslations("gallery");
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || isFetchingMore || error) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          onLoadMore();
        }
      },
      { rootMargin: "1800px 0px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, isFetchingMore, error, onLoadMore]);

  return (
    <div className="py-8 text-center">
      <div ref={sentinelRef} className="h-4 w-full" aria-hidden="true" />
      {error ? (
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
      ) : hasMore ? (
        <button
          type="button"
          disabled={isFetchingMore}
          onClick={onLoadMore}
          className="rounded-xl border px-5 py-2.5 text-sm font-medium transition-colors duration-150 disabled:opacity-60"
          style={{
            backgroundColor: "var(--fb-surface)",
            borderColor: "var(--fb-elevated-surface)",
            color: "var(--fb-text-primary)"
          }}
        >
          {isFetchingMore ? t("loading") : t("loadMore")}
        </button>
      ) : (
        <p className="text-xs" style={{ color: "var(--fb-text-secondary)" }}>
          {t("endOfResults")}
        </p>
      )}
    </div>
  );
}
