package met

import (
	"context"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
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
		baseURL = "https://collectionapi.metmuseum.org"
	}
	if client == nil {
		client = security.NewSafeHTTPClient(4 * time.Second)
	}
	return &Adapter{
		baseURL: strings.TrimRight(baseURL, "/"),
		client:  client,
	}
}

func (a *Adapter) ID() string   { return "met" }
func (a *Adapter) Name() string { return "The Metropolitan Museum of Art" }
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
			"mediaType":   providers.FilterUnsupported,
			"orientation": providers.FilterUnsupported,
			"license":     providers.FilterNative,
		},
	}
}

type searchPayload struct {
	Total     int   `json:"total"`
	ObjectIDs []int `json:"objectIDs"`
}

type objectPayload struct {
	ObjectID          int    `json:"objectID"`
	IsPublicDomain    bool   `json:"isPublicDomain"`
	PrimaryImage      string `json:"primaryImage"`
	PrimaryImageSmall string `json:"primaryImageSmall"`
	Department        string `json:"department"`
	Title             string `json:"title"`
	ArtistDisplayName string `json:"artistDisplayName"`
	ObjectDate        string `json:"objectDate"`
	Medium            string `json:"medium"`
	ObjectURL         string `json:"objectURL"`
}

func (a *Adapter) Search(ctx context.Context, req providers.SearchRequest) (providers.SearchResult, error) {
	offset := providers.ParseOffsetCursor(req.Cursor, 0)
	limit := req.Limit
	if limit <= 0 || limit > 12 {
		limit = 10
	}
	q := strings.TrimSpace(req.Query)
	if q == "" {
		q = "painting"
	}

	params := url.Values{}
	params.Set("hasImages", "true")
	params.Set("q", q)
	params.Set("offset", strconv.Itoa(offset))
	params.Set("limit", strconv.Itoa(limit))

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, a.baseURL+"/public/collection/v1.1/search?"+params.Encode(), nil)
	if err != nil {
		return providers.SearchResult{}, err
	}

	var payload searchPayload
	if err := providers.FetchJSON(ctx, a.client, httpReq, &payload); err != nil {
		return providers.SearchResult{}, err
	}

	ids := payload.ObjectIDs
	if len(ids) > limit {
		ids = ids[:limit]
	}

	results := make([]*providers.ImageAsset, len(ids))
	sem := make(chan struct{}, 4)
	var wg sync.WaitGroup
	for i, objID := range ids {
		wg.Add(1)
		go func(idx int, id int) {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()
			asset, err := a.GetAsset(ctx, strconv.Itoa(id))
			if err == nil && asset != nil {
				results[idx] = asset
			}
		}(i, objID)
	}
	wg.Wait()

	items := make([]providers.ImageAsset, 0, len(ids))
	for _, item := range results {
		if item != nil {
			items = append(items, *item)
		}
	}

	nextOffset := offset + len(ids)
	hasMore := nextOffset < payload.Total && len(ids) > 0
	nextCursor := ""
	if hasMore {
		nextCursor = strconv.Itoa(nextOffset)
	}

	return providers.SearchResult{
		Items:      items,
		NextCursor: nextCursor,
		HasMore:    hasMore,
	}, nil
}

func (a *Adapter) GetAsset(ctx context.Context, externalID string) (*providers.ImageAsset, error) {
	endpoint := fmt.Sprintf("%s/public/collection/v1/objects/%s", a.baseURL, url.PathEscape(externalID))
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, err
	}
	var obj objectPayload
	if err := providers.FetchJSON(ctx, a.client, httpReq, &obj); err != nil {
		return nil, err
	}
	if !obj.IsPublicDomain || (obj.PrimaryImage == "" && obj.PrimaryImageSmall == "") {
		return nil, providers.ErrAssetNotFound
	}
	orig := obj.PrimaryImage
	if orig == "" {
		orig = obj.PrimaryImageSmall
	}
	thumb := obj.PrimaryImageSmall
	if thumb == "" {
		thumb = orig
	}
	extID := strconv.Itoa(obj.ObjectID)
	lic := licensing.Resolve("cc0", "", "https://creativecommons.org/publicdomain/zero/1.0/")
	pageURL := obj.ObjectURL
	if pageURL == "" {
		pageURL = "https://www.metmuseum.org/art/collection/search/" + extID
	}

	return &providers.ImageAsset{
		ID:                "met:" + extID,
		Provider:          "met",
		ExternalID:        extID,
		OriginalSource:    "met",
		Title:             providers.SanitizedPtr(obj.Title, 300),
		ThumbnailURL:      thumb,
		PreviewURL:        thumb,
		OriginalURL:       orig,
		SourcePageURL:     pageURL,
		Format:            providers.StrPtr("jpeg"),
		AuthorID:          providers.StrPtr(obj.ArtistDisplayName),
		AuthorName:        providers.StrPtr(obj.ArtistDisplayName),
		Tags:              []string{},
		CategoryIDs:       []string{},
		License:           lic,
		PublishedAt:       providers.StrPtr(obj.ObjectDate),
		Maturity:          "safe",
		PublicationStatus: "published",
		Variants:          []providers.AssetVariant{},
		Capabilities:      providers.ExternalCapabilities(true, true, true),
		Provenance: map[string]any{
			"department": obj.Department,
			"medium":     obj.Medium,
		},
		FetchedAt: providers.NowRFC3339(),
	}, nil
}

func (a *Adapter) GetAuthor(ctx context.Context, authorID string) (*providers.AuthorProfile, error) {
	return &providers.AuthorProfile{
		ID:       authorID,
		Provider: "met",
		Name:     authorID,
		IsNative: false,
	}, nil
}

func (a *Adapter) SearchAuthorAssets(ctx context.Context, authorID string, cursor string, limit int) (providers.SearchResult, error) {
	return a.Search(ctx, providers.SearchRequest{Query: authorID, Cursor: cursor, Limit: limit})
}

func (a *Adapter) ResolveDownload(ctx context.Context, externalID string) (string, error) {
	asset, err := a.GetAsset(ctx, externalID)
	if err != nil {
		return "", err
	}
	return asset.OriginalURL, nil
}

func (a *Adapter) Health(ctx context.Context) error {
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, a.baseURL+"/public/collection/v1.1/search?hasImages=true&q=sun&limit=1", nil)
	if err != nil {
		return err
	}
	var payload searchPayload
	return providers.FetchJSON(ctx, a.client, httpReq, &payload)
}
