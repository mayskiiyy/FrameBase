"use client";

import { useEffect, useState } from "react";

interface ProgressiveImageProps {
  src: string;
  alt: string;
  aspectRatio?: number | null;
  width?: number | null;
  height?: number | null;
  className?: string;
  imgClassName?: string;
  eager?: boolean;
  fetchPriority?: "high" | "low" | "auto";
  unavailableLabel?: string;
}

export function ProgressiveImage({
  src,
  alt,
  aspectRatio,
  width,
  height,
  className = "",
  imgClassName = "",
  eager = false,
  fetchPriority = "auto",
  unavailableLabel = "Image unavailable"
}: ProgressiveImageProps) {
  const [failed, setFailed] = useState(!src);

  useEffect(() => {
    setFailed(!src);
  }, [src]);

  const safeRatio = aspectRatio && aspectRatio > 0.2 && aspectRatio < 5 ? aspectRatio : 4 / 3;

  return (
    <div
      className={`relative w-full overflow-hidden ${className}`}
      style={{
        aspectRatio: String(safeRatio),
        backgroundColor: "var(--fb-surface-container)"
      }}
    >
      {failed ? (
        <div
          className="flex h-full w-full items-center justify-center p-4 text-center text-xs"
          style={{ color: "var(--fb-text-secondary)" }}
        >
          {unavailableLabel}
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          width={width && width > 0 ? width : 400}
          height={height && height > 0 ? height : Math.round(400 / safeRatio)}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          fetchPriority={fetchPriority}
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover ${imgClassName}`}
        />
      )}
    </div>
  );
}
