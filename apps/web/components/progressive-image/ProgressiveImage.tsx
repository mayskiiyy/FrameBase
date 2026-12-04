"use client";

import { useState } from "react";

interface ProgressiveImageProps {
  src: string;
  alt: string;
  aspectRatio?: number | null;
  className?: string;
  imgClassName?: string;
  priority?: boolean;
}

export function ProgressiveImage({
  src,
  alt,
  aspectRatio,
  className = "",
  imgClassName = "",
  priority = false
}: ProgressiveImageProps) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  const safeRatio = aspectRatio && aspectRatio > 0.2 && aspectRatio < 5 ? aspectRatio : 4 / 3;

  return (
    <div
      className={`relative w-full overflow-hidden ${className}`}
      style={{
        aspectRatio: String(safeRatio),
        backgroundColor: "var(--fb-surface-container)"
      }}
    >
      {!loaded && !failed && (
        <div
          className="absolute inset-0 animate-pulse"
          style={{ backgroundColor: "var(--fb-elevated-surface)" }}
        />
      )}
      {failed ? (
        <div
          className="flex h-full w-full items-center justify-center p-4 text-center text-xs"
          style={{ color: "var(--fb-text-secondary)" }}
        >
          Image unavailable
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          fetchPriority={priority ? "high" : "auto"}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover transition-opacity duration-200 ${
            loaded ? "opacity-100" : "opacity-0"
          } ${imgClassName}`}
        />
      )}
    </div>
  );
}
