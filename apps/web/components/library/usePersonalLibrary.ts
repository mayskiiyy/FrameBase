"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  CollectionSummary,
  HistoryResponse,
  ImageAsset
} from "@framebase/shared-types";
import { useAuth } from "@/components/auth/AuthProvider";

const GUEST_FAVS_KEY = "fb-guest-favorites";
const GUEST_LIKES_KEY = "fb-guest-likes";
const GUEST_HISTORY_KEY = "fb-guest-history";
const GUEST_SAVE_HISTORY_KEY = "fb-guest-save-history";

export function readGuestFavorites(): ImageAsset[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(GUEST_FAVS_KEY);
    return raw ? (JSON.parse(raw) as ImageAsset[]) : [];
  } catch {
    return [];
  }
}

function readGuestLikes(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(GUEST_LIKES_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function readGuestHistory(): HistoryResponse {
  if (typeof window === "undefined") {
    return { saveHistory: true, searches: [], views: [], downloads: [] };
  }
  const saveHistory = localStorage.getItem(GUEST_SAVE_HISTORY_KEY) !== "false";
  try {
    const raw = localStorage.getItem(GUEST_HISTORY_KEY);
    if (!raw) {
      return { saveHistory, searches: [], views: [], downloads: [] };
    }
    const parsed = JSON.parse(raw) as Partial<HistoryResponse>;
    return {
      saveHistory,
      searches: parsed.searches || [],
      views: parsed.views || [],
      downloads: parsed.downloads || []
    };
  } catch {
    return { saveHistory, searches: [], views: [], downloads: [] };
  }
}

export function writeGuestHistory(next: HistoryResponse) {
  if (typeof window === "undefined") return;
  localStorage.setItem(GUEST_SAVE_HISTORY_KEY, String(next.saveHistory));
  localStorage.setItem(
    GUEST_HISTORY_KEY,
    JSON.stringify({
      searches: next.searches.slice(0, 60),
      views: next.views.slice(0, 60),
      downloads: next.downloads.slice(0, 60)
    })
  );
}

export function usePersonalLibrary() {
  const { user, loading: authLoading, apiFetch } = useAuth();
  const [favorites, setFavorites] = useState<ImageAsset[]>([]);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [collections, setCollections] = useState<CollectionSummary[]>([]);
  const [guestFavCount, setGuestFavCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const loadLibrary = useCallback(async () => {
    if (authLoading) return;
    setLoading(true);
    if (!user) {
      const guestFavs = readGuestFavorites();
      setFavorites(guestFavs);
      setSavedIds(new Set(guestFavs.map((i) => i.id)));
      setLikedIds(new Set(readGuestLikes()));
      setCollections([]);
      setGuestFavCount(0);
      setLoading(false);
      return;
    }

    setGuestFavCount(readGuestFavorites().length);
    try {
      const [favRes, likeRes, colRes] = await Promise.all([
        apiFetch("/api/v1/me/favorites"),
        apiFetch("/api/v1/me/likes"),
        apiFetch("/api/v1/me/collections")
      ]);
      if (favRes.ok) {
        const data = (await favRes.json()) as { items?: ImageAsset[] };
        const items = data.items || [];
        setFavorites(items);
        setSavedIds(new Set(items.map((i) => i.id)));
      }
      if (likeRes.ok) {
        const data = (await likeRes.json()) as { assetIds?: string[] };
        setLikedIds(new Set(data.assetIds || []));
      }
      if (colRes.ok) {
        const data = (await colRes.json()) as { items?: CollectionSummary[] };
        setCollections(data.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, [user, authLoading, apiFetch]);

  useEffect(() => {
    void loadLibrary();
  }, [loadLibrary]);

  const toggleLike = useCallback(
    async (asset: ImageAsset) => {
      const wasLiked = likedIds.has(asset.id);
      setLikedIds((prev) => {
        const next = new Set(prev);
        if (wasLiked) next.delete(asset.id);
        else next.add(asset.id);
        if (!user) {
          localStorage.setItem(GUEST_LIKES_KEY, JSON.stringify(Array.from(next)));
        }
        return next;
      });
      if (!user) return;
      const res = await apiFetch(`/api/v1/me/likes/${encodeURIComponent(asset.id)}`, {
        method: wasLiked ? "DELETE" : "PUT"
      });
      if (!res.ok) {
        setLikedIds((prev) => {
          const revert = new Set(prev);
          if (wasLiked) revert.add(asset.id);
          else revert.delete(asset.id);
          return revert;
        });
      }
    },
    [likedIds, user, apiFetch]
  );

  const toggleSave = useCallback(
    async (asset: ImageAsset) => {
      const wasSaved = savedIds.has(asset.id);
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (wasSaved) next.delete(asset.id);
        else next.add(asset.id);
        return next;
      });
      setFavorites((prev) => {
        const next = wasSaved
          ? prev.filter((item) => item.id !== asset.id)
          : [asset, ...prev.filter((item) => item.id !== asset.id)].slice(0, 500);
        if (!user) {
          localStorage.setItem(GUEST_FAVS_KEY, JSON.stringify(next.slice(0, 200)));
        }
        return next;
      });
      if (!user) return;
      const res = await apiFetch(`/api/v1/me/favorites/${encodeURIComponent(asset.id)}`, {
        method: wasSaved ? "DELETE" : "PUT",
        body: wasSaved ? undefined : JSON.stringify({ asset })
      });
      if (!res.ok) {
        await loadLibrary();
      }
    },
    [savedIds, user, apiFetch, loadLibrary]
  );

  const syncGuestFavorites = useCallback(async () => {
    if (!user) return 0;
    const guestFavs = readGuestFavorites();
    if (guestFavs.length === 0) return 0;
    const res = await apiFetch("/api/v1/me/favorites/sync", {
      method: "POST",
      body: JSON.stringify({ items: guestFavs })
    });
    if (!res.ok) return 0;
    const data = (await res.json()) as { imported?: number };
    localStorage.removeItem(GUEST_FAVS_KEY);
    setGuestFavCount(0);
    await loadLibrary();
    return data.imported || 0;
  }, [user, apiFetch, loadLibrary]);

  const createCollection = useCallback(
    async (payload: {
      title: string;
      description?: string;
      visibility?: "private" | "unlisted" | "public";
      kind?: "collection" | "moodboard";
    }) => {
      if (!user) return null;
      const res = await apiFetch("/api/v1/collections", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      if (!res.ok) return null;
      const created = (await res.json()) as CollectionSummary;
      setCollections((prev) => [created, ...prev]);
      return created;
    },
    [user, apiFetch]
  );

  const addToCollection = useCallback(
    async (collectionId: string, asset: ImageAsset, note = "") => {
      if (!user) return false;
      const res = await apiFetch(`/api/v1/collections/${encodeURIComponent(collectionId)}/items`, {
        method: "POST",
        body: JSON.stringify({ assetId: asset.id, asset, note })
      });
      if (res.ok) {
        await loadLibrary();
        return true;
      }
      return false;
    },
    [user, apiFetch, loadLibrary]
  );

  const recordSearch = useCallback(
    async (query: string, filters: Record<string, unknown>, resultCount: number) => {
      const trimmed = query.trim();
      if (!trimmed) return;
      if (!user) {
        const hist = readGuestHistory();
        if (!hist.saveHistory) return;
        const entry = {
          id: `gsh_${Date.now()}`,
          query: trimmed,
          filters,
          resultCount,
          createdAt: new Date().toISOString()
        };
        const deduped = hist.searches.filter((s) => s.query !== trimmed);
        writeGuestHistory({ ...hist, searches: [entry, ...deduped] });
        return;
      }
      await apiFetch("/api/v1/me/history/search", {
        method: "POST",
        body: JSON.stringify({ query: trimmed, filters, resultCount })
      });
    },
    [user, apiFetch]
  );

  const recordView = useCallback(
    async (asset: ImageAsset) => {
      if (!user) {
        const hist = readGuestHistory();
        if (!hist.saveHistory) return;
        const entry = {
          assetId: asset.id,
          asset,
          viewedAt: new Date().toISOString()
        };
        const deduped = hist.views.filter((v) => v.assetId !== asset.id);
        writeGuestHistory({ ...hist, views: [entry, ...deduped] });
        return;
      }
      await apiFetch("/api/v1/me/history/view", {
        method: "POST",
        body: JSON.stringify({ assetId: asset.id, asset })
      });
    },
    [user, apiFetch]
  );

  const recordDownload = useCallback(
    async (asset: ImageAsset, format = "") => {
      if (!user) {
        const hist = readGuestHistory();
        if (!hist.saveHistory) return;
        const entry = {
          id: `gdh_${Date.now()}`,
          assetId: asset.id,
          asset,
          format: format || asset.format || "",
          createdAt: new Date().toISOString()
        };
        writeGuestHistory({ ...hist, downloads: [entry, ...hist.downloads] });
        return;
      }
      await apiFetch("/api/v1/me/history/download", {
        method: "POST",
        body: JSON.stringify({ assetId: asset.id, asset, format })
      });
    },
    [user, apiFetch]
  );

  return {
    user,
    loading,
    favorites,
    likedIds,
    savedIds,
    collections,
    guestFavCount,
    reload: loadLibrary,
    toggleLike,
    toggleSave,
    syncGuestFavorites,
    createCollection,
    addToCollection,
    recordSearch,
    recordView,
    recordDownload
  };
}
