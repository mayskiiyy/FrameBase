package smithsonian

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
	apiKey  string
	client  *http.Client
}

func New(baseURL string, apiKey string, client *http.Client) *Adapter {
	if baseURL == "" {
		baseURL = "https://api.si.edu/openaccess/api/v1.0"
	}
	if client == nil {
		client = security.NewSafeHTTPClient(4 * time.Second)
	}
	return &Adapter{
		baseURL: strings.TrimRight(baseURL, "/"),
		apiKey:  strings.TrimSpace(apiKey),
		client:  client,
	}
}

func (a *Adapter) ID() string   { return "smithsonian" }
func (a *Adapter) Name() string { return "Smithsonian Open Access" }
func (a *Adapter) Weight() int  { return 6 }

func (a *Adapter) Capabilities() providers.Capabilities {
	return providers.Capabilities{
		Search:         a.apiKey != "",
		Similar:        false,
		VisualSearch:   false,
		Random:         false,
		Trending:       false,
		CanDirectEmbed: true,
		CanDownload:    true,
		FilterSupport: map[string]providers.FilterMode{
			"mediaType":   providers.FilterPost,
			"orientation": providers.FilterUnsupported,
			"license":     providers.FilterPost,
		},
	}
}

type searchPayload struct {
	Response struct {
		RowCount int       `json:"rowCount"`
		Rows     []rowItem `json:"rows"`
	} `json:"response"`
}

type rowItem struct {
	ID      string `json:"id"`
	Title   string `json:"title"`
	Content struct {
		DescriptiveNonRepeating struct {
			RecordLink  string `json:"record_link"`
			UnitCode    string `json:"unit_code"`
			OnlineMedia struct {
				Media []mediaItem `json:"media"`
			} `json:"online_media"`
		} `json:"descriptiveNonRepeating"`
		FreeText struct {
			Name  []freeTextItem `json:"name"`
			Notes []freeTextItem `json:"notes"`
		} `json:"freetext"`
	} `json:"content"`
}

type freeTextItem struct {
	Content string `json:"content"`
}

type mediaItem struct {
	Type      string `json:"type"`
	Content   string `json:"content"`
	Thumbnail string `json:"thumbnail"`
	Usage     struct {
		Access string `json:"access"`
	} `json:"usage"`
}

func (a *Adapter) Search(ctx context.Context, req providers.SearchRequest) (providers.SearchResult, error) {
	if a.apiKey == "" {
		return providers.SearchResult{}, providers.ErrProviderDisabled
	}

	start := providers.ParseOffsetCursor(req.Cursor, 0)
	limit := req.Limit
	if limit <= 0 || limit > 20 {
		limit = 15
	}
	q := strings.TrimSpace(req.Query)
	if q == "" {
		q = "nature"
	}

	params := url.Values{}
	params.Set("api_key", a.apiKey)
	params.Set("q", q+" AND online_media_type:Images")
	params.Set("start", strconv.Itoa(start))
	params.Set("rows", strconv.Itoa(limit))

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, a.baseURL+"/search?"+params.Encode(), nil)
	if err != nil {
		return providers.SearchResult{}, err
	}

	var payload searchPayload
	if err := providers.FetchJSON(ctx, a.client, httpReq, &payload); err != nil {
		return providers.SearchResult{}, err
	}

	items := make([]providers.ImageAsset, 0, len(payload.Response.Rows))
	for _, r := range payload.Response.Rows {
		mapped, ok := mapRow(r)
		if ok {
			items = append(items, mapped)
		}
	}

	nextStart := start + len(payload.Response.Rows)
	hasMore := nextStart < payload.Response.RowCount && len(items) > 0
	nextCursor := ""
	if hasMore {
		nextCursor = strconv.Itoa(nextStart)
	}

	return providers.SearchResult{
		Items:      items,
		NextCursor: nextCursor,
		HasMore:    hasMore,
	}, nil
}

func (a *Adapter) GetAsset(ctx context.Context, externalID string) (*providers.ImageAsset, error) {
	if a.apiKey == "" {
		return nil, providers.ErrProviderDisabled
	}
	endpoint := fmt.Sprintf("%s/content/%s?api_key=%s", a.baseURL, url.PathEscape(externalID), url.QueryEscape(a.apiKey))
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, err
	}
	var payload struct {
		Response rowItem `json:"response"`
	}
	if err := providers.FetchJSON(ctx, a.client, httpReq, &payload); err != nil {
		return nil, err
	}
	mapped, ok := mapRow(payload.Response)
	if !ok {
		return nil, providers.ErrAssetNotFound
	}
	return &mapped, nil
}

func (a *Adapter) GetAuthor(ctx context.Context, authorID string) (*providers.AuthorProfile, error) {
	return &providers.AuthorProfile{
		ID:       authorID,
		Provider: "smithsonian",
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
	if a.apiKey == "" {
		return providers.ErrProviderDisabled
	}
	_, err := a.Search(ctx, providers.SearchRequest{Query: "sun", Limit: 1})
	return err
}

func mapRow(r rowItem) (providers.ImageAsset, bool) {
	for _, m := range r.Content.DescriptiveNonRepeating.OnlineMedia.Media {
		if !strings.EqualFold(m.Type, "Images") || m.Content == "" {
			continue
		}
		if !strings.EqualFold(m.Usage.Access, "CC0") {
			continue
		}
		thumb := m.Thumbnail
		if thumb == "" {
			thumb = m.Content
		}
		author := ""
		if len(r.Content.FreeText.Name) > 0 {
			author = r.Content.FreeText.Name[0].Content
		}
		desc := ""
		if len(r.Content.FreeText.Notes) > 0 {
			desc = r.Content.FreeText.Notes[0].Content
		}
		lic := licensing.Resolve("cc0", "", "https://creativecommons.org/publicdomain/zero/1.0/")
		pageURL := r.Content.DescriptiveNonRepeating.RecordLink
		if pageURL == "" {
			pageURL = "https://www.si.edu/object/" + url.PathEscape(r.ID)
		}

		return providers.ImageAsset{
			ID:                "smithsonian:" + r.ID,
			Provider:          "smithsonian",
			ExternalID:        r.ID,
			OriginalSource:    "smithsonian",
			Title:             providers.SanitizedPtr(r.Title, 300),
			Description:       providers.SanitizedPtr(desc, 3000),
			ThumbnailURL:      providers.UpgradeToHTTPS(thumb),
			PreviewURL:        providers.UpgradeToHTTPS(thumb),
			OriginalURL:       providers.UpgradeToHTTPS(m.Content),
			SourcePageURL:     pageURL,
			AuthorID:          providers.StrPtr(author),
			AuthorName:        providers.StrPtr(author),
			Tags:              []string{},
			CategoryIDs:       []string{},
			License:           lic,
			Maturity:          "safe",
			PublicationStatus: "published",
			Variants:          []providers.AssetVariant{},
			Capabilities:      providers.ExternalCapabilities(true, true, true),
			FetchedAt:         providers.NowRFC3339(),
		}, true
	}
	return providers.ImageAsset{}, false
}
