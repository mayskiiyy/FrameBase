package nasa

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
	baseURL string
	client  *http.Client
}

func New(baseURL string, client *http.Client) *Adapter {
	if baseURL == "" {
		baseURL = "https://images-api.nasa.gov"
	}
	if client == nil {
		client = security.NewSafeHTTPClient(4 * time.Second)
	}
	return &Adapter{
		baseURL: strings.TrimRight(baseURL, "/"),
		client:  client,
	}
}

func (a *Adapter) ID() string   { return "nasa" }
func (a *Adapter) Name() string { return "NASA Images" }
func (a *Adapter) Weight() int  { return 8 }

func (a *Adapter) Capabilities() providers.Capabilities {
	return providers.Capabilities{
		Search:         true,
		Similar:        false,
		VisualSearch:   false,
		Random:         false,
		Trending:       false,
		CanDirectEmbed: true,
		CanDownload:    true,
		FilterSupport: map[string]providers.FilterMode{
			"mediaType":   providers.FilterNative,
			"orientation": providers.FilterUnsupported,
			"license":     providers.FilterUnsupported,
			"format":      providers.FilterPost,
		},
	}
}

type searchPayload struct {
	Collection struct {
		Items []collectionItem `json:"items"`
		Links []linkItem       `json:"links"`
	} `json:"collection"`
}

type collectionItem struct {
	Href  string     `json:"href"`
	Data  []dataItem `json:"data"`
	Links []linkItem `json:"links"`
}

type dataItem struct {
	NasaID       string   `json:"nasa_id"`
	Title        string   `json:"title"`
	Description  string   `json:"description"`
	Center       string   `json:"center"`
	DateCreated  string   `json:"date_created"`
	Photographer string   `json:"photographer"`
	Keywords     []string `json:"keywords"`
}

type linkItem struct {
	Href string `json:"href"`
	Rel  string `json:"rel"`
}

type assetManifest struct {
	Collection struct {
		Items []struct {
			Href string `json:"href"`
		} `json:"items"`
	} `json:"collection"`
}

func (a *Adapter) Search(ctx context.Context, req providers.SearchRequest) (providers.SearchResult, error) {
	page := providers.ParseOffsetCursor(req.Cursor, 1)
	if page < 1 {
		page = 1
	}
	limit := req.Limit
	if limit <= 0 || limit > 24 {
		limit = 20
	}
	q := strings.TrimSpace(req.Query)
	if q == "" {
		q = "nebula"
	}

	params := url.Values{}
	params.Set("q", q)
	params.Set("media_type", "image")
	params.Set("page", strconv.Itoa(page))
	params.Set("page_size", strconv.Itoa(limit))

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, a.baseURL+"/search?"+params.Encode(), nil)
	if err != nil {
		return providers.SearchResult{}, err
	}

	var payload searchPayload
	if err := providers.FetchJSON(ctx, a.client, httpReq, &payload); err != nil {
		return providers.SearchResult{}, err
	}

	items := make([]providers.ImageAsset, 0, len(payload.Collection.Items))
	for _, item := range payload.Collection.Items {
		if len(item.Data) == 0 {
			continue
		}
		mapped, ok := mapItem(item)
		if ok {
			items = append(items, mapped)
		}
	}

	hasMore := false
	for _, l := range payload.Collection.Links {
		if l.Rel == "next" {
			hasMore = true
			break
		}
	}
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
	params := url.Values{}
	params.Set("nasa_id", externalID)
	params.Set("media_type", "image")
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, a.baseURL+"/search?"+params.Encode(), nil)
	if err != nil {
		return nil, err
	}

	var payload searchPayload
	if err := providers.FetchJSON(ctx, a.client, httpReq, &payload); err != nil {
		return nil, err
	}
	if len(payload.Collection.Items) == 0 || len(payload.Collection.Items[0].Data) == 0 {
		return nil, providers.ErrAssetNotFound
	}
	mapped, ok := mapItem(payload.Collection.Items[0])
	if !ok {
		return nil, providers.ErrAssetNotFound
	}
	return &mapped, nil
}

func (a *Adapter) GetAuthor(ctx context.Context, authorID string) (*providers.AuthorProfile, error) {
	return &providers.AuthorProfile{
		ID:       authorID,
		Provider: "nasa",
		Name:     authorID,
		IsNative: false,
	}, nil
}

func (a *Adapter) SearchAuthorAssets(ctx context.Context, authorID string, cursor string, limit int) (providers.SearchResult, error) {
	return a.Search(ctx, providers.SearchRequest{Query: authorID, Cursor: cursor, Limit: limit})
}

func (a *Adapter) ResolveDownload(ctx context.Context, externalID string) (string, error) {
	endpoint := fmt.Sprintf("%s/asset/%s", a.baseURL, url.PathEscape(externalID))
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return "", err
	}
	var manifest assetManifest
	if err := providers.FetchJSON(ctx, a.client, httpReq, &manifest); err != nil {
		return "", err
	}
	for _, it := range manifest.Collection.Items {
		if strings.Contains(it.Href, "~orig.") || strings.Contains(it.Href, "~large.") {
			return providers.UpgradeToHTTPS(it.Href), nil
		}
	}
	for _, it := range manifest.Collection.Items {
		lower := strings.ToLower(it.Href)
		if strings.HasSuffix(lower, ".jpg") || strings.HasSuffix(lower, ".png") {
			return providers.UpgradeToHTTPS(it.Href), nil
		}
	}
	return "", providers.ErrAssetNotFound
}

func (a *Adapter) Health(ctx context.Context) error {
	_, err := a.Search(ctx, providers.SearchRequest{Query: "earth", Limit: 1})
	return err
}

func mapItem(item collectionItem) (providers.ImageAsset, bool) {
	d := item.Data[0]
	preview := ""
	for _, l := range item.Links {
		if l.Rel == "preview" && l.Href != "" {
			preview = providers.UpgradeToHTTPS(l.Href)
			break
		}
	}
	if preview == "" {
		return providers.ImageAsset{}, false
	}

	orig := strings.Replace(preview, "~thumb.", "~orig.", 1)
	lic := licensing.Resolve("nasa-media-guidelines", "", "")
	author := d.Photographer
	if strings.TrimSpace(author) == "" {
		author = d.Center
	}
	if strings.TrimSpace(author) == "" {
		author = "NASA"
	}

	return providers.ImageAsset{
		ID:                "nasa:" + d.NasaID,
		Provider:          "nasa",
		ExternalID:        d.NasaID,
		OriginalSource:    "nasa",
		Title:             providers.SanitizedPtr(d.Title, 300),
		Description:       providers.SanitizedPtr(d.Description, 3000),
		ThumbnailURL:      preview,
		PreviewURL:        preview,
		OriginalURL:       orig,
		SourcePageURL:     "https://images.nasa.gov/details/" + url.PathEscape(d.NasaID),
		AuthorID:          providers.StrPtr(author),
		AuthorName:        providers.StrPtr(author),
		Tags:              d.Keywords,
		CategoryIDs:       []string{},
		License:           lic,
		PublishedAt:       providers.StrPtr(d.DateCreated),
		Maturity:          "safe",
		PublicationStatus: "published",
		Variants:          []providers.AssetVariant{},
		Capabilities:      providers.ExternalCapabilities(true, true, false),
		Provenance: map[string]any{
			"center": d.Center,
		},
		FetchedAt: providers.NowRFC3339(),
	}, true
}
