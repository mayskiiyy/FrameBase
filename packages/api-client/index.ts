import type {
  AttributionInfo,
  CollectionDetailResponse,
  CollectionSummary,
  HealthResponse,
  HistoryResponse,
  ImageAsset,
  ProviderInfo,
  ReadinessResponse,
  SearchResponse
} from "@framebase/shared-types";

export interface SearchParams {
  q?: string;
  cursor?: string;
  limit?: number;
  orientation?: string;
  commercial?: string;
  format?: string;
  safeSearch?: boolean;
  providers?: string[];
}

export class FramebaseClient {
  private readonly baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        Accept: "application/json",
        ...init?.headers
      }
    });

    if (!response.ok) {
      throw new Error(`API request failed: ${response.status}`);
    }

    return (await response.json()) as T;
  }

  healthLive(): Promise<HealthResponse> {
    return this.request<HealthResponse>("/api/v1/health/live");
  }

  healthReady(): Promise<ReadinessResponse> {
    return this.request<ReadinessResponse>("/api/v1/health/ready");
  }

  listProviders(): Promise<{ providers: ProviderInfo[] }> {
    return this.request<{ providers: ProviderInfo[] }>("/api/v1/providers");
  }

  discover(cursor?: string, limit = 24): Promise<SearchResponse> {
    const query = new URLSearchParams();
    if (cursor) query.set("cursor", cursor);
    query.set("limit", String(limit));
    return this.request<SearchResponse>(`/api/v1/discover?${query.toString()}`);
  }

  search(params: SearchParams): Promise<SearchResponse> {
    const query = new URLSearchParams();
    if (params.q) query.set("q", params.q);
    if (params.cursor) query.set("cursor", params.cursor);
    if (params.limit) query.set("limit", String(params.limit));
    if (params.orientation) query.set("orientation", params.orientation);
    if (params.commercial) query.set("commercial", params.commercial);
    if (params.format) query.set("format", params.format);
    if (params.safeSearch !== undefined) query.set("safeSearch", String(params.safeSearch));
    if (params.providers && params.providers.length > 0) {
      query.set("providers", params.providers.join(","));
    }
    const qs = query.toString();
    return this.request<SearchResponse>(`/api/v1/search${qs ? `?${qs}` : ""}`);
  }

  getAsset(id: string): Promise<ImageAsset> {
    return this.request<ImageAsset>(`/api/v1/assets/${encodeURIComponent(id)}`);
  }

  getAttribution(id: string): Promise<AttributionInfo> {
    return this.request<AttributionInfo>(`/api/v1/assets/${encodeURIComponent(id)}/attribution`);
  }

  listPublicCollections(): Promise<{ items: CollectionSummary[] }> {
    return this.request<{ items: CollectionSummary[] }>("/api/v1/collections/public");
  }

  getCollection(id: string): Promise<CollectionDetailResponse> {
    return this.request<CollectionDetailResponse>(`/api/v1/collections/${encodeURIComponent(id)}`);
  }

  getHistory(): Promise<HistoryResponse> {
    return this.request<HistoryResponse>("/api/v1/me/history");
  }
}
