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

export type CollectionVisibility = "private" | "unlisted" | "public";
export type CollectionKind = "collection" | "moodboard";

export interface CollectionSummary {
  id: string;
  ownerUserId: string;
  ownerUsername: string;
  ownerDisplayName: string;
  title: string;
  description: string;
  visibility: CollectionVisibility;
  kind: CollectionKind;
  coverUrl: string;
  itemCount: number;
  previewUrls: string[];
  isOwner: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CollectionItem {
  id: string;
  assetId: string;
  asset: ImageAsset;
  note: string;
  position: number;
  posX: number;
  posY: number;
  width: number;
  height: number;
  zIndex: number;
  addedAt: string;
}

export interface CollectionDetailResponse {
  collection: CollectionSummary;
  items: CollectionItem[];
}

export interface SearchHistoryEntry {
  id: string;
  query: string;
  filters: Record<string, unknown>;
  resultCount: number;
  createdAt: string;
}

export interface ViewHistoryEntry {
  assetId: string;
  asset: ImageAsset;
  viewedAt: string;
}

export interface DownloadHistoryEntry {
  id: string;
  assetId: string;
  asset: ImageAsset;
  format: string;
  createdAt: string;
}

export interface HistoryResponse {
  saveHistory: boolean;
  searches: SearchHistoryEntry[];
  views: ViewHistoryEntry[];
  downloads: DownloadHistoryEntry[];
}

export type UserRole = "user" | "moderator" | "admin" | "root";

export interface AdminOverview {
  totalUsers: number;
  verifiedUsers: number;
  blockedUsers: number;
  rootCount: number;
  adminCount: number;
  moderatorCount: number;
  pendingModeration: number;
  openReports: number;
  publishedAssets: number;
  totalAssets: number;
  totalCollections: number;
  activeSessions: number;
  totalStorageBytes: number;
  globalQuotaBytes: number;
}

export interface AdminUserSummary {
  id: string;
  email: string;
  username: string;
  displayName: string;
  role: UserRole;
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  isBlocked: boolean;
  activeSessions: number;
  photoCount: number;
  storageBytes: number;
  collectionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUserSession {
  id: string;
  userAgent: string;
  expiresAt: string;
  createdAt: string;
}

export interface AdminAuditEntry {
  id: string;
  actorUserId: string | null;
  actorUsername: string;
  action: string;
  targetType: string;
  targetId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface AdminUserDetailResponse {
  user: AdminUserSummary;
  profile: {
    bio: string;
    location: string;
    website: string;
  };
  sessions: AdminUserSession[];
  audit: AdminAuditEntry[];
}

export interface AdminUsersListResponse {
  items: AdminUserSummary[];
  total: number;
  limit: number;
  offset: number;
}

export interface AdminReportItem {
  id: string;
  assetId: string;
  reason: string;
  details: string;
  status: string;
  resolutionNote: string;
  createdAt: string;
  updatedAt: string;
}
