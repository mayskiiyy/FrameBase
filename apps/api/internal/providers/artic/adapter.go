package artic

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
	iiifBase  string
	client    *http.Client
	userAgent string
}

func New(baseURL string, client *http.Client) *Adapter {
	if baseURL == "" {
		baseURL = "https://api.artic.edu/api/v1"
	}
	if client == nil {
		client = security.NewSafeHTTPClient(4 * time.Second)
	}
	return &Adapter{
		baseURL:   strings.TrimRight(baseURL, "/"),
		iiifBase:  "https://www.artic.edu/iiif/2",
		client:    client,
		userAgent: "Framebase/0.1 (contact@framebase.local)",
	}
}

func (a *Adapter) ID() string   { return "artic" }
func (a *Adapter) Name() string { return "Art Institute of Chicago" }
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
			"orientation": providers.FilterPost,
			"license":     providers.FilterNative,
		},
	}
}

type searchPayload struct {
	Config struct {
		IIIFURL string `json:"iiif_url"`
	} `json:"config"`
	Pagination struct {
		CurrentPage int `json:"current_page"`
		TotalPages  int `json:"total_pages"`
	} `json:"pagination"`
	Data []artworkItem `json:"data"`
}

type singlePayload struct {
	Config struct {
		IIIFURL string `json:"iiif_url"`
	} `json:"config"`
	Data artworkItem `json:"data"`
}

type artworkItem struct {
	ID             int    `json:"id"`
	Title          string `json:"title"`
	ImageID        string `json:"image_id"`
	ArtistTitle    string `json:"artist_title"`
	ArtistDisplay  string `json:"artist_display"`
	DateDisplay    string `json:"date_display"`
	MediumDisplay  string `json:"medium_display"`
	IsPublicDomain bool   `json:"is_public_domain"`
}

func (a *Adapter) Search(ctx context.Context, req providers.SearchRequest) (providers.SearchResult, error) {
	page := providers.ParseOffsetCursor(req.Cursor, 1)
	if page < 1 {
		page = 1
	}
	limit := req.Limit
	if limit <= 0 || limit > 25 {
		limit = 20
	}
	q := strings.TrimSpace(req.Query)
	if q == "" {
		q = "landscape"
	}

	params := url.Values{}
	params.Set("q", q)
	params.Set("query[term][is_public_domain]", "true")
	params.Set("fields", "id,title,image_id,artist_title,artist_display,date_display,medium_display,is_public_domain")
	params.Set("page", strconv.Itoa(page))
	params.Set("limit", strconv.Itoa(limit))

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, a.baseURL+"/artworks/search?"+params.Encode(), nil)
	if err != nil {
		return providers.SearchResult{}, err
	}
	httpReq.Header.Set("AIC-User-Agent", a.userAgent)

	var payload searchPayload
	if err := providers.FetchJSON(ctx, a.client, httpReq, &payload); err != nil {
		return providers.SearchResult{}, err
	}

	iiif := a.iiifBase
	if payload.Config.IIIFURL != "" {
		iiif = strings.TrimRight(payload.Config.IIIFURL, "/")
	}

	items := make([]providers.ImageAsset, 0, len(payload.Data))
	for _, art := range payload.Data {
		if !art.IsPublicDomain || art.ImageID == "" {
			continue
		}
		items = append(items, mapArtwork(art, iiif))
	}

	hasMore := payload.Pagination.CurrentPage < payload.Pagination.TotalPages && len(items) > 0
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
	endpoint := fmt.Sprintf("%s/artworks/%s?fields=id,title,image_id,artist_title,artist_display,date_display,medium_display,is_public_domain", a.baseURL, url.PathEscape(externalID))
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("AIC-User-Agent", a.userAgent)

	var payload singlePayload
	if err := providers.FetchJSON(ctx, a.client, httpReq, &payload); err != nil {
		return nil, err
	}
	if !payload.Data.IsPublicDomain || payload.Data.ImageID == "" {
		return nil, providers.ErrAssetNotFound
	}
	iiif := a.iiifBase
	if payload.Config.IIIFURL != "" {
		iiif = strings.TrimRight(payload.Config.IIIFURL, "/")
	}
	mapped := mapArtwork(payload.Data, iiif)
	return &mapped, nil
}

func (a *Adapter) GetAuthor(ctx context.Context, authorID string) (*providers.AuthorProfile, error) {
	return &providers.AuthorProfile{
		ID:       authorID,
		Provider: "artic",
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
	_, err := a.Search(ctx, providers.SearchRequest{Query: "sun", Limit: 1})
	return err
}

func mapArtwork(art artworkItem, iiif string) providers.ImageAsset {
	extID := strconv.Itoa(art.ID)
	thumb := fmt.Sprintf("%s/%s/full/400,/0/default.jpg", iiif, art.ImageID)
	preview := fmt.Sprintf("%s/%s/full/843,/0/default.jpg", iiif, art.ImageID)
	full := fmt.Sprintf("%s/%s/full/1686,/0/default.jpg", iiif, art.ImageID)

	author := strings.TrimSpace(art.ArtistTitle)
	if author == "" {
		author = strings.TrimSpace(art.ArtistDisplay)
	}
	lic := licensing.Resolve("cc0", "", "https://creativecommons.org/publicdomain/zero/1.0/")

	return providers.ImageAsset{
		ID:                "artic:" + extID,
		Provider:          "artic",
		ExternalID:        extID,
		OriginalSource:    "artic",
		Title:             providers.SanitizedPtr(art.Title, 300),
		ThumbnailURL:      thumb,
		PreviewURL:        preview,
		OriginalURL:       full,
		SourcePageURL:     "https://www.artic.edu/artworks/" + extID,
		Format:            providers.StrPtr("jpeg"),
		AuthorID:          providers.StrPtr(author),
		AuthorName:        providers.StrPtr(author),
		Tags:              []string{},
		CategoryIDs:       []string{},
		License:           lic,
		PublishedAt:       providers.StrPtr(art.DateDisplay),
		Maturity:          "safe",
		PublicationStatus: "published",
		Variants:          []providers.AssetVariant{},
		Capabilities:      providers.ExternalCapabilities(true, true, true),
		Provenance: map[string]any{
			"medium": art.MediumDisplay,
		},
		FetchedAt: providers.NowRFC3339(),
	}
}
