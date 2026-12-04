package openverse

import (
	"context"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/mayskiiyy/framebase/apps/api/internal/licensing"
	"github.com/mayskiiyy/framebase/apps/api/internal/providers"
	"github.com/mayskiiyy/framebase/apps/api/internal/security"
)

type Adapter struct {
	baseURL   string
	client    *http.Client
	userAgent string
}

func New(baseURL string, client *http.Client) *Adapter {
	if baseURL == "" {
		baseURL = "https://api.openverse.org/v1"
	}
	if client == nil {
		client = security.NewSafeHTTPClient(4 * time.Second)
	}
	return &Adapter{
		baseURL:   strings.TrimRight(baseURL, "/"),
		client:    client,
		userAgent: "Framebase/0.1 (open-media-aggregator)",
	}
}

func (a *Adapter) ID() string   { return "openverse" }
func (a *Adapter) Name() string { return "Openverse" }
func (a *Adapter) Weight() int  { return 25 }

func (a *Adapter) Capabilities() providers.Capabilities {
	return providers.Capabilities{
		Search:         true,
		Similar:        true,
		VisualSearch:   false,
		Random:         false,
		Trending:       false,
		CanDirectEmbed: true,
		CanDownload:    true,
		FilterSupport: map[string]providers.FilterMode{
			"mediaType":   providers.FilterNative,
			"orientation": providers.FilterNative,
			"license":     providers.FilterNative,
			"format":      providers.FilterPost,
		},
	}
}

type searchPayload struct {
	ResultCount int         `json:"result_count"`
	PageCount   int         `json:"page_count"`
	Page        int         `json:"page"`
	Results     []imageItem `json:"results"`
}

type imageItem struct {
	ID                string   `json:"id"`
	Title             string   `json:"title"`
	URL               string   `json:"url"`
	Thumbnail         string   `json:"thumbnail"`
	ForeignLandingURL string   `json:"foreign_landing_url"`
	Creator           string   `json:"creator"`
	CreatorURL        string   `json:"creator_url"`
	License           string   `json:"license"`
	LicenseVersion    string   `json:"license_version"`
	LicenseURL        string   `json:"license_url"`
	Source            string   `json:"source"`
	Category          string   `json:"category"`
	Width             int      `json:"width"`
	Height            int      `json:"height"`
	Mature            bool     `json:"mature"`
	Filetype          string   `json:"filetype"`
	Tags              []tagObj `json:"tags"`
}

type tagObj struct {
	Name string `json:"name"`
}

func (a *Adapter) Search(ctx context.Context, req providers.SearchRequest) (providers.SearchResult, error) {
	page := parsePage(req.Cursor)
	limit := req.Limit
	if limit <= 0 || limit > 20 {
		limit = 20
	}

	params := url.Values{}
	if strings.TrimSpace(req.Query) != "" {
		params.Set("q", strings.TrimSpace(req.Query))
	} else {
		params.Set("q", "nature")
	}
	params.Set("page", strconv.Itoa(page))
	params.Set("page_size", strconv.Itoa(limit))
	if req.SafeSearch {
		params.Set("mature", "false")
	}
	if aspect := mapAspect(req.Orientation); aspect != "" {
		params.Set("aspect_ratio", aspect)
	}
	if req.License != "" {
		params.Set("license", req.License)
	}

	endpoint := fmt.Sprintf("%s/images/?%s", a.baseURL, params.Encode())
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return providers.SearchResult{}, err
	}
	httpReq.Header.Set("User-Agent", a.userAgent)

	var payload searchPayload
	if err := fetchWithClient(ctx, a.client, httpReq, &payload); err != nil {
		return providers.SearchResult{}, err
	}

	items := make([]providers.ImageAsset, 0, len(payload.Results))
	for _, r := range payload.Results {
		if req.SafeSearch && r.Mature {
			continue
		}
		if r.URL == "" {
			continue
		}
		items = append(items, mapItem(r))
	}

	hasMore := payload.Page < payload.PageCount && len(items) > 0
	nextCursor := ""
	if hasMore {
		nextCursor = strconv.Itoa(page + 1)
	}

	return providers.SearchResult{
		Items:      items,
		NextCursor: nextCursor,
		HasMore:    hasMore,
	}, nil
}

func (a *Adapter) GetAsset(ctx context.Context, externalID string) (*providers.ImageAsset, error) {
	endpoint := fmt.Sprintf("%s/images/%s/", a.baseURL, url.PathEscape(externalID))
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("User-Agent", a.userAgent)

	var item imageItem
	if err := fetchWithClient(ctx, a.client, httpReq, &item); err != nil {
		return nil, err
	}
	mapped := mapItem(item)
	return &mapped, nil
}

func (a *Adapter) GetAuthor(ctx context.Context, authorID string) (*providers.AuthorProfile, error) {
	return &providers.AuthorProfile{
		ID:       authorID,
		Provider: "openverse",
		Name:     authorID,
		IsNative: false,
	}, nil
}

func (a *Adapter) SearchAuthorAssets(ctx context.Context, authorID string, cursor string, limit int) (providers.SearchResult, error) {
	page := parsePage(cursor)
	if limit <= 0 || limit > 20 {
		limit = 20
	}
	params := url.Values{}
	params.Set("creator", strings.TrimSpace(authorID))
	params.Set("page", strconv.Itoa(page))
	params.Set("page_size", strconv.Itoa(limit))
	params.Set("mature", "false")

	endpoint := fmt.Sprintf("%s/images/?%s", a.baseURL, params.Encode())
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return providers.SearchResult{}, err
	}
	httpReq.Header.Set("User-Agent", a.userAgent)

	var payload searchPayload
	if err := fetchWithClient(ctx, a.client, httpReq, &payload); err != nil {
		return providers.SearchResult{}, err
	}
	items := make([]providers.ImageAsset, 0, len(payload.Results))
	for _, r := range payload.Results {
		if r.Mature || r.URL == "" {
			continue
		}
		items = append(items, mapItem(r))
	}
	hasMore := payload.Page < payload.PageCount && len(items) > 0
	nextCursor := ""
	if hasMore {
		nextCursor = strconv.Itoa(page + 1)
	}
	return providers.SearchResult{
		Items:      items,
		NextCursor: nextCursor,
		HasMore:    hasMore,
	}, nil
}

func (a *Adapter) ResolveDownload(ctx context.Context, externalID string) (string, error) {
	asset, err := a.GetAsset(ctx, externalID)
	if err != nil {
		return "", err
	}
	return asset.OriginalURL, nil
}

func (a *Adapter) Health(ctx context.Context) error {
	endpoint := fmt.Sprintf("%s/images/?q=sky&page_size=1", a.baseURL)
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return err
	}
	httpReq.Header.Set("User-Agent", a.userAgent)
	var payload searchPayload
	return fetchWithClient(ctx, a.client, httpReq, &payload)
}

func mapItem(r imageItem) providers.ImageAsset {
	thumb := r.Thumbnail
	if thumb == "" {
		thumb = r.URL
	}
	lic := licensing.Resolve(r.License, r.LicenseVersion, r.LicenseURL)
	tags := make([]string, 0, len(r.Tags))
	for _, t := range r.Tags {
		if strings.TrimSpace(t.Name) != "" {
			tags = append(tags, strings.TrimSpace(t.Name))
		}
	}
	maturity := "safe"
	if r.Mature {
		maturity = "sensitive"
	}

	var w, h *int
	var ratio *float64
	if r.Width > 0 && r.Height > 0 {
		wv, hv := r.Width, r.Height
		w, h = &wv, &hv
		rv := float64(wv) / float64(hv)
		ratio = &rv
	}

	return providers.ImageAsset{
		ID:                "openverse:" + r.ID,
		Provider:          "openverse",
		ExternalID:        r.ID,
		OriginalSource:    fallbackSource(r.Source),
		Title:             cleanPtr(r.Title),
		ThumbnailURL:      thumb,
		PreviewURL:        thumb,
		OriginalURL:       r.URL,
		SourcePageURL:     r.ForeignLandingURL,
		Width:             w,
		Height:            h,
		AspectRatio:       ratio,
		Format:            cleanPtr(r.Filetype),
		AuthorID:          cleanPtr(r.Creator),
		AuthorName:        cleanPtr(r.Creator),
		AuthorURL:         cleanPtr(r.CreatorURL),
		Tags:              tags,
		CategoryIDs:       []string{},
		License:           lic,
		Maturity:          maturity,
		PublicationStatus: "published",
		Variants:          []providers.AssetVariant{},
		Capabilities: providers.AssetCapabilities{
			View:          true,
			Download:      true,
			Modify:        lic.ModificationsAllowed == "allowed" || lic.ModificationsAllowed == "share_alike",
			CacheMetadata: true,
			DirectURL:     true,
		},
		FetchedAt: time.Now().UTC().Format(time.RFC3339),
	}
}

func parsePage(cursor string) int {
	if n, err := strconv.Atoi(cursor); err == nil && n > 0 {
		return n
	}
	return 1
}

func mapAspect(orientation string) string {
	switch orientation {
	case "horizontal", "landscape":
		return "wide"
	case "vertical", "portrait":
		return "tall"
	case "square":
		return "square"
	default:
		return ""
	}
}

func fallbackSource(s string) string {
	if strings.TrimSpace(s) == "" {
		return "openverse"
	}
	return s
}

func cleanPtr(v string) *string {
	t := security.SanitizePlainText(v, 300)
	if t == "" {
		return nil
	}
	return &t
}

func fetchWithClient(ctx context.Context, client *http.Client, req *http.Request, target any) error {
	return providers.FetchJSON(ctx, client, req, target)
}
