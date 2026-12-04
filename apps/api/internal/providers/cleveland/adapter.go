package cleveland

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
		baseURL = "https://openaccess-api.clevelandart.org"
	}
	if client == nil {
		client = security.NewSafeHTTPClient(4 * time.Second)
	}
	return &Adapter{
		baseURL: strings.TrimRight(baseURL, "/"),
		client:  client,
	}
}

func (a *Adapter) ID() string   { return "cleveland" }
func (a *Adapter) Name() string { return "Cleveland Museum of Art" }
func (a *Adapter) Weight() int  { return 5 }

func (a *Adapter) Capabilities() providers.Capabilities {
	return providers.Capabilities{
		Search:         true,
		Similar:        false,
		VisualSearch:   true,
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
	Info struct {
		Total int `json:"total"`
	} `json:"info"`
	Data []artworkItem `json:"data"`
}

type singlePayload struct {
	Data artworkItem `json:"data"`
}

type artworkItem struct {
	ID                 int    `json:"id"`
	Title              string `json:"title"`
	Description        string `json:"description"`
	ShareLicenseStatus string `json:"share_license_status"`
	CreationDate       string `json:"creation_date"`
	URL                string `json:"url"`
	Creators           []struct {
		Description string `json:"description"`
	} `json:"creators"`
	Images struct {
		Web   imageVariant `json:"web"`
		Print imageVariant `json:"print"`
		Full  imageVariant `json:"full"`
	} `json:"images"`
}

type imageVariant struct {
	URL    string `json:"url"`
	Width  string `json:"width"`
	Height string `json:"height"`
}

func (a *Adapter) Search(ctx context.Context, req providers.SearchRequest) (providers.SearchResult, error) {
	skip := providers.ParseOffsetCursor(req.Cursor, 0)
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
	params.Set("has_image", "1")
	params.Set("cc0", "1")
	params.Set("skip", strconv.Itoa(skip))
	params.Set("limit", strconv.Itoa(limit))

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, a.baseURL+"/api/artworks/?"+params.Encode(), nil)
	if err != nil {
		return providers.SearchResult{}, err
	}

	var payload searchPayload
	if err := providers.FetchJSON(ctx, a.client, httpReq, &payload); err != nil {
		return providers.SearchResult{}, err
	}

	items := make([]providers.ImageAsset, 0, len(payload.Data))
	for _, art := range payload.Data {
		mapped, ok := mapArtwork(art)
		if ok {
			items = append(items, mapped)
		}
	}

	nextSkip := skip + len(payload.Data)
	hasMore := nextSkip < payload.Info.Total && len(items) > 0
	nextCursor := ""
	if hasMore {
		nextCursor = strconv.Itoa(nextSkip)
	}

	return providers.SearchResult{
		Items:      items,
		NextCursor: nextCursor,
		HasMore:    hasMore,
	}, nil
}

func (a *Adapter) GetAsset(ctx context.Context, externalID string) (*providers.ImageAsset, error) {
	endpoint := fmt.Sprintf("%s/api/artworks/%s", a.baseURL, url.PathEscape(externalID))
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, err
	}
	var payload singlePayload
	if err := providers.FetchJSON(ctx, a.client, httpReq, &payload); err != nil {
		return nil, err
	}
	mapped, ok := mapArtwork(payload.Data)
	if !ok {
		return nil, providers.ErrAssetNotFound
	}
	return &mapped, nil
}

func (a *Adapter) GetAuthor(ctx context.Context, authorID string) (*providers.AuthorProfile, error) {
	return &providers.AuthorProfile{
		ID:       authorID,
		Provider: "cleveland",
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

func mapArtwork(art artworkItem) (providers.ImageAsset, bool) {
	if !strings.EqualFold(art.ShareLicenseStatus, "CC0") {
		return providers.ImageAsset{}, false
	}
	webURL := art.Images.Web.URL
	origURL := art.Images.Full.URL
	if origURL == "" {
		origURL = art.Images.Print.URL
	}
	if origURL == "" {
		origURL = webURL
	}
	if webURL == "" {
		webURL = origURL
	}
	if webURL == "" {
		return providers.ImageAsset{}, false
	}

	w, _ := strconv.Atoi(art.Images.Web.Width)
	h, _ := strconv.Atoi(art.Images.Web.Height)
	author := ""
	if len(art.Creators) > 0 {
		author = art.Creators[0].Description
	}
	extID := strconv.Itoa(art.ID)
	lic := licensing.Resolve("cc0", "", "https://creativecommons.org/publicdomain/zero/1.0/")
	pageURL := art.URL
	if pageURL == "" {
		pageURL = "https://www.clevelandart.org/art/" + extID
	}

	return providers.ImageAsset{
		ID:                "cleveland:" + extID,
		Provider:          "cleveland",
		ExternalID:        extID,
		OriginalSource:    "cleveland",
		Title:             providers.SanitizedPtr(art.Title, 300),
		Description:       providers.SanitizedPtr(art.Description, 3000),
		ThumbnailURL:      webURL,
		PreviewURL:        webURL,
		OriginalURL:       origURL,
		SourcePageURL:     pageURL,
		Width:             providers.IntPtr(w),
		Height:            providers.IntPtr(h),
		AspectRatio:       providers.AspectPtr(w, h),
		Format:            providers.StrPtr("jpeg"),
		AuthorID:          providers.StrPtr(author),
		AuthorName:        providers.StrPtr(author),
		Tags:              []string{},
		CategoryIDs:       []string{},
		License:           lic,
		PublishedAt:       providers.StrPtr(art.CreationDate),
		Maturity:          "safe",
		PublicationStatus: "published",
		Variants:          []providers.AssetVariant{},
		Capabilities:      providers.ExternalCapabilities(true, true, true),
		FetchedAt:         providers.NowRFC3339(),
	}, true
}
