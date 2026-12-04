export type Locale = "en" | "ru" | "uk" | "pl";

export type ThemeMode = "light" | "dark" | "system";

export type GalleryMode = "masonry" | "justified" | "grid";

export type PublicationStatus =
  | "draft"
  | "uploading"
  | "processing"
  | "pending_review"
  | "published"
  | "rejected"
  | "hidden"
  | "deleted"
  | "failed";

export type MaturityLevel = "safe" | "sensitive" | "restricted";

export interface LicenseInfo {
  code: string;
  name: string;
  url: string | null;
  commercialUse: "allowed" | "restricted" | "unconfirmed";
  modificationsAllowed: "allowed" | "share_alike" | "non_commercial" | "none" | "unconfirmed";
  attributionRequired: boolean;
  verified: boolean;
}

export interface ImageAsset {
  id: string;
  provider: string;
  externalId: string;
  originalSource: string;
  ownerUserId: string | null;
  title: string | null;
  description: string | null;
  altText: string | null;
  descriptionLanguage: string | null;
  thumbnailUrl: string;
  previewUrl: string;
  originalUrl: string;
  sourcePageUrl: string;
  width: number | null;
  height: number | null;
  aspectRatio: number | null;
  format: string | null;
  mimeType: string | null;
  fileSize: number | null;
  authorId: string | null;
  authorName?: string | null;
  authorUrl?: string | null;
  tags: string[];
  categoryIds: string[];
  license: LicenseInfo;
  sourceHash: string | null;
  publishedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  maturity: MaturityLevel;
  publicationStatus: PublicationStatus;
  fetchedAt: string;
}

export interface AttributionInfo {
  plainText: string;
  markdown: string;
  html: string;
}

export interface ProviderInfo {
  id: string;
  name: string;
  enabled: boolean;
  approved: boolean;
  weight: number;
}

export interface SearchResponse {
  items: ImageAsset[];
  nextCursor: string | null;
  hasMore: boolean;
  partial: boolean;
  providerStatuses: Record<string, string>;
  appliedFilters: Record<string, unknown>;
  unsupportedFilters: string[];
  requestId: string;
}

export interface HealthResponse {
  status: "ok";
  version: string;
  timestamp: string;
}

export interface ReadinessResponse {
  status: "ready" | "degraded" | "unavailable";
  checks: Record<string, string>;
  timestamp: string;
}
