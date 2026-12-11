import type { GalleryMode } from "@framebase/shared-types";

export interface DiscoverFilterPrefs {
  orientation: string;
  commercial: string;
  provider: string;
}

const SAFE_SEARCH_KEY = "fb-safe-search";
const GALLERY_MODE_KEY = "fb-gallery-mode";
const DISCOVER_FILTERS_KEY = "fb-discover-filters";
const SIDEBAR_COLLAPSED_KEY = "fb-sidebar-collapsed";
const SAVE_HISTORY_KEY = "fb-guest-save-history";

export function isGalleryMode(value: unknown): value is GalleryMode {
  return value === "masonry" || value === "justified" || value === "grid";
}

export function readStoredSafeSearch(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return localStorage.getItem(SAFE_SEARCH_KEY) !== "false";
  } catch {
    return true;
  }
}

export function writeStoredSafeSearch(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SAFE_SEARCH_KEY, String(enabled));
  } catch {
  }
}

export function readStoredGalleryMode(): GalleryMode {
  if (typeof window === "undefined") return "masonry";
  try {
    const raw = localStorage.getItem(GALLERY_MODE_KEY);
    return isGalleryMode(raw) ? raw : "masonry";
  } catch {
    return "masonry";
  }
}

export function writeStoredGalleryMode(mode: GalleryMode): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(GALLERY_MODE_KEY, mode);
  } catch {
  }
}

export function readStoredDiscoverFilters(): DiscoverFilterPrefs {
  if (typeof window === "undefined") {
    return { orientation: "", commercial: "", provider: "" };
  }
  try {
    const raw = localStorage.getItem(DISCOVER_FILTERS_KEY);
    if (!raw) return { orientation: "", commercial: "", provider: "" };
    const parsed = JSON.parse(raw) as Partial<DiscoverFilterPrefs>;
    return {
      orientation: typeof parsed.orientation === "string" ? parsed.orientation : "",
      commercial: typeof parsed.commercial === "string" ? parsed.commercial : "",
      provider: typeof parsed.provider === "string" ? parsed.provider : ""
    };
  } catch {
    return { orientation: "", commercial: "", provider: "" };
  }
}

export function writeStoredDiscoverFilters(filters: DiscoverFilterPrefs): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      DISCOVER_FILTERS_KEY,
      JSON.stringify({
        orientation: filters.orientation,
        commercial: filters.commercial,
        provider: filters.provider
      })
    );
  } catch {
  }
}

export function readStoredSidebarCollapsed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
  } catch {
    return false;
  }
}

export function writeStoredSidebarCollapsed(collapsed: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(collapsed));
  } catch {
  }
}

export function writeStoredSaveHistory(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SAVE_HISTORY_KEY, String(enabled));
  } catch {
  }
}
