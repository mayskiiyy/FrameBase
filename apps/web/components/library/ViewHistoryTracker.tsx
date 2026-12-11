"use client";

import { useEffect, useRef } from "react";
import type { ImageAsset } from "@framebase/shared-types";
import { useAuth } from "@/components/auth/AuthProvider";

export function ViewHistoryTracker({ asset }: { asset: ImageAsset }) {
  const { user, loading, apiFetch } = useAuth();
  const recordedIdRef = useRef<string>("");

  useEffect(() => {
    if (loading || !user || recordedIdRef.current === asset.id) return;
    recordedIdRef.current = asset.id;
    void apiFetch("/api/v1/me/history/view", {
      method: "POST",
      body: JSON.stringify({ assetId: asset.id, asset })
    });
  }, [loading, user, asset, apiFetch]);

  return null;
}
