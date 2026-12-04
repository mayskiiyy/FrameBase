package unsplash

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
	accessKey string
	approved  bool
	client    *http.Client
}

func New(baseURL, accessKey string, approved bool, client *http.Client) *Adapter {
	if baseURL == "" {
		baseURL = "https://api.unsplash.com"
	}
	if client == nil {
		client = security.NewSafeHTTPClient(4 * time.Second)
	}
	return &Adapter{
		baseURL:   strings.TrimRight(baseURL, "/"),
		accessKey: strings.TrimSpace(accessKey),
		approved:  approved,
		client:    client,
	}
}

func (a *Adapter) ID() string   { return "unsplash" }
func (a *Adapter) Name() string { return "Unsplash" }
func (a *Adapter) Weight() int  { return 20 }

func (a *Adapter) Capabilities() providers.Capabilities {
	return providers.Capabilities{
		Search:         a.approved && a.accessKey != "",
		Similar:        false,
		VisualSearch:   false,
		Random:         false,
		Trending:       false,
		CanDirectEmbed: a.approved,
		CanDownload:    a.approved,
		FilterSupport: map[string]providers.FilterMode{
			"orientation": providers.FilterNative,
			"color":       providers.FilterNative,
		},
	}
}

type searchPayload struct {
	TotalPages int         `json:"total_pages"`
	Results    []photoItem `json:"results"`
}

type photoItem struct {
	ID             string `json:"id"`
	Description    string `json:"description"`
	AltDescription string `json:"alt_description"`
	Width          int    `json:"width"`
	Height         int    `json:"height"`
	URLs           struct {
		Raw     string `json:"raw"`
		Full    string `json:"full"`
		Regular string `json:"regular"`
		Small   string `json:"small"`
		Thumb   string `json:"thumb"`
	} `json:"urls"`
	Links struct {
		HTML             string `json:"html"`
		DownloadLocation string `json:"download_location"`
	} `json:"links"`
	User struct {
		Username string `json:"username"`
		Name     string `json:"name"`
		Links    struct {
			HTML string `json:"html"`
		} `json:"links"`
	} `json:"user"`
}

func (a *Adapter) Search(ctx context.Context, req providers.SearchRequest) (providers.SearchResult, error) {
	if !a.approved || a.accessKey == "" {
		return providers.SearchResult{}, providers.ErrProviderDisabled
	}

	page := providers.ParseOffsetCursor(req.Cursor, 1)
	if page < 1 {
		page = 1
	}
	limit := req.Limit
	if limit <= 0 || limit > 30 {
		limit = 20
	}

	params := url.Values{}
	params.Set("query", strings.TrimSpace(req.Query))
	params.Set("page", strconv.Itoa(page))
	params.Set("per_page", strconv.Itoa(limit))

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, a.baseURL+"/search/photos?"+params.Encode(), nil)
	if err != nil {
		return providers.SearchResult{}, err
	}
	httpReq.Header.Set("Authorization", "Client-ID "+a.accessKey)
	httpReq.Header.Set("Accept-Version", "v1")

	var payload searchPayload
	if err := providers.FetchJSON(ctx, a.client, httpReq, &payload); err != nil {
		return providers.SearchResult{}, err
	}

	items := make([]providers.ImageAsset, 0, len(payload.Results))
	for _, p := range payload.Results {
		items = append(items, mapPhoto(p))
	}

	hasMore := page < payload.TotalPages && len(items) > 0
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
	if !a.approved || a.accessKey == "" {
		return nil, providers.ErrProviderDisabled
	}
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, fmt.Sprintf("%s/photos/%s", a.baseURL, url.PathEscape(externalID)), nil)
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("Authorization", "Client-ID "+a.accessKey)
	httpReq.Header.Set("Accept-Version", "v1")

	var item photoItem
	if err := providers.FetchJSON(ctx, a.client, httpReq, &item); err != nil {
		return nil, err
	}
	mapped := mapPhoto(item)
	return &mapped, nil
}

func (a *Adapter) GetAuthor(ctx context.Context, authorID string) (*providers.AuthorProfile, error) {
	if !a.approved {
		return nil, providers.ErrProviderDisabled
	}
	return &providers.AuthorProfile{
		ID:       authorID,
		Provider: "unsplash",
		Name:     authorID,
		Username: &authorID,
		IsNative: false,
	}, nil
}

func (a *Adapter) SearchAuthorAssets(ctx context.Context, authorID string, cursor string, limit int) (providers.SearchResult, error) {
	return providers.SearchResult{}, providers.ErrProviderDisabled
}

func (a *Adapter) ResolveDownload(ctx context.Context, externalID string) (string, error) {
	if !a.approved {
		return "", providers.ErrProviderDisabled
	}
	asset, err := a.GetAsset(ctx, externalID)
	if err != nil {
		return "", err
	}
	return asset.OriginalURL, nil
}

func (a *Adapter) Health(ctx context.Context) error {
	if !a.approved {
		return providers.ErrProviderDisabled
	}
	return nil
}

func mapPhoto(p photoItem) providers.ImageAsset {
	title := p.AltDescription
	if title == "" {
		title = p.Description
	}
	lic := licensing.Resolve("unsplash", "", "")
	return providers.ImageAsset{
		ID:                "unsplash:" + p.ID,
		Provider:          "unsplash",
		ExternalID:        p.ID,
		OriginalSource:    "unsplash",
		Title:             providers.SanitizedPtr(title, 300),
		Description:       providers.SanitizedPtr(p.Description, 2000),
		AltText:           providers.SanitizedPtr(p.AltDescription, 300),
		ThumbnailURL:      p.URLs.Small,
		PreviewURL:        p.URLs.Regular,
		OriginalURL:       p.URLs.Full,
		SourcePageURL:     appendUTM(p.Links.HTML),
		Width:             providers.IntPtr(p.Width),
		Height:            providers.IntPtr(p.Height),
		AspectRatio:       providers.AspectPtr(p.Width, p.Height),
		AuthorID:          providers.StrPtr(p.User.Username),
		AuthorName:        providers.StrPtr(p.User.Name),
		AuthorURL:         providers.StrPtr(appendUTM(p.User.Links.HTML)),
		Tags:              []string{},
		CategoryIDs:       []string{},
		License:           lic,
		Maturity:          "safe",
		PublicationStatus: "published",
		Variants:          []providers.AssetVariant{},
		Capabilities:      providers.ExternalCapabilities(true, true, false),
		FetchedAt:         providers.NowRFC3339(),
	}
}

func appendUTM(raw string) string {
	if raw == "" {
		return ""
	}
	sep := "?"
	if strings.Contains(raw, "?") {
		sep = "&"
	}
	return raw + sep + "utm_source=framebase&utm_medium=referral"
}
