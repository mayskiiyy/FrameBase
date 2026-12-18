package wikimedia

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
	endpoint  string
	client    *http.Client
	userAgent string
}

func New(endpoint string, client *http.Client) *Adapter {
	if endpoint == "" {
		endpoint = "https://commons.wikimedia.org/w/api.php"
	}
	if client == nil {
		client = security.NewSafeHTTPClient(4 * time.Second)
	}
	return &Adapter{
		endpoint:  endpoint,
		client:    client,
		userAgent: "Framebase/0.1 (https://framebase.local; open-media-aggregator)",
	}
}

func (a *Adapter) ID() string   { return "wikimedia" }
func (a *Adapter) Name() string { return "Wikimedia Commons" }
func (a *Adapter) Weight() int  { return 20 }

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
			"mediaType":   providers.FilterPost,
			"orientation": providers.FilterPost,
			"license":     providers.FilterPost,
			"format":      providers.FilterPost,
		},
	}
}

type apiResponse struct {
	Continue struct {
		GSROffset int `json:"gsroffset"`
	} `json:"continue"`
	Query struct {
		Pages map[string]pageItem `json:"pages"`
	} `json:"query"`
}

type pageItem struct {
	PageID    int             `json:"pageid"`
	Title     string          `json:"title"`
	ImageInfo []imageInfoItem `json:"imageinfo"`
}

type imageInfoItem struct {
	Size           int64                      `json:"size"`
	Width          int                        `json:"width"`
	Height         int                        `json:"height"`
	URL            string                     `json:"url"`
	DescriptionURL string                     `json:"descriptionurl"`
	ThumbURL       string                     `json:"thumburl"`
	Mime           string                     `json:"mime"`
	SHA1           string                     `json:"sha1"`
	ExtMetadata    map[string]extMetadataItem `json:"extmetadata"`
}

type extMetadataItem struct {
	Value any `json:"value"`
}

func (a *Adapter) Search(ctx context.Context, req providers.SearchRequest) (providers.SearchResult, error) {
	limit := req.Limit
	if limit <= 0 || limit > 25 {
		limit = 20
	}
	offset := providers.ParseOffsetCursor(req.Cursor, 0)
	queryTerm := strings.TrimSpace(req.Query)
	if queryTerm == "" {
		queryTerm = "landscape"
	}

	params := url.Values{}
	params.Set("action", "query")
	params.Set("generator", "search")
	params.Set("gsrsearch", queryTerm)
	params.Set("gsrnamespace", "6")
	params.Set("gsrlimit", strconv.Itoa(limit))
	params.Set("gsroffset", strconv.Itoa(offset))
	params.Set("prop", "imageinfo")
	params.Set("iiprop", "url|size|mime|sha1|extmetadata")
	params.Set("iiurlwidth", "330")
	params.Set("format", "json")

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, a.endpoint+"?"+params.Encode(), nil)
	if err != nil {
		return providers.SearchResult{}, err
	}
	httpReq.Header.Set("User-Agent", a.userAgent)

	var payload apiResponse
	if err := providers.FetchJSON(ctx, a.client, httpReq, &payload); err != nil {
		return providers.SearchResult{}, err
	}

	items := make([]providers.ImageAsset, 0, len(payload.Query.Pages))
	for _, p := range payload.Query.Pages {
		if len(p.ImageInfo) == 0 {
			continue
		}
		info := p.ImageInfo[0]
		if info.URL == "" {
			continue
		}
		if !isSupportedImageMime(info.Mime) {
			continue
		}
		items = append(items, mapPage(p, info))
	}

	hasMore := payload.Continue.GSROffset > 0 && len(items) > 0
	nextCursor := ""
	if hasMore {
		nextCursor = strconv.Itoa(payload.Continue.GSROffset)
	}

	return providers.SearchResult{
		Items:      items,
		NextCursor: nextCursor,
		HasMore:    hasMore,
	}, nil
}

func (a *Adapter) GetAsset(ctx context.Context, externalID string) (*providers.ImageAsset, error) {
	params := url.Values{}
	params.Set("action", "query")
	params.Set("pageids", externalID)
	params.Set("prop", "imageinfo")
	params.Set("iiprop", "url|size|mime|sha1|extmetadata")
	params.Set("iiurlwidth", "1000")
	params.Set("format", "json")

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, a.endpoint+"?"+params.Encode(), nil)
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("User-Agent", a.userAgent)

	var payload apiResponse
	if err := providers.FetchJSON(ctx, a.client, httpReq, &payload); err != nil {
		return nil, err
	}
	p, ok := payload.Query.Pages[externalID]
	if !ok || len(p.ImageInfo) == 0 {
		return nil, providers.ErrAssetNotFound
	}
	mapped := mapPage(p, p.ImageInfo[0])
	return &mapped, nil
}

func (a *Adapter) GetAuthor(ctx context.Context, authorID string) (*providers.AuthorProfile, error) {
	return &providers.AuthorProfile{
		ID:       authorID,
		Provider: "wikimedia",
		Name:     authorID,
		IsNative: false,
	}, nil
}

func (a *Adapter) SearchAuthorAssets(ctx context.Context, authorID string, cursor string, limit int) (providers.SearchResult, error) {
	return providers.SearchResult{}, providers.ErrUnsupported
}

func (a *Adapter) ResolveDownload(ctx context.Context, externalID string) (string, error) {
	asset, err := a.GetAsset(ctx, externalID)
	if err != nil {
		return "", err
	}
	return asset.OriginalURL, nil
}

func (a *Adapter) Health(ctx context.Context) error {
	_, err := a.Search(ctx, providers.SearchRequest{Query: "earth", Limit: 1, SafeSearch: true})
	return err
}

func mapPage(p pageItem, info imageInfoItem) providers.ImageAsset {
	title := strings.TrimPrefix(p.Title, "File:")
	if obj := extMetaString(info.ExtMetadata, "ObjectName"); obj != "" {
		title = security.SanitizePlainText(obj, 200)
	}
	desc := security.SanitizePlainText(extMetaString(info.ExtMetadata, "ImageDescription"), 2000)
	artist := security.SanitizePlainText(extMetaString(info.ExtMetadata, "Artist"), 200)
	licShort := extMetaString(info.ExtMetadata, "LicenseShortName")
	licURL := extMetaString(info.ExtMetadata, "LicenseUrl")

	lic := licensing.Resolve(licShort, "", licURL)
	thumb := info.ThumbURL
	if thumb == "" {
		thumb = info.URL
	}
	extID := strconv.Itoa(p.PageID)
	format := formatFromMime(info.Mime)
	pageURL := info.DescriptionURL
	if pageURL == "" {
		pageURL = fmt.Sprintf("https://commons.wikimedia.org/?curid=%d", p.PageID)
	}

	return providers.ImageAsset{
		ID:                "wikimedia:" + extID,
		Provider:          "wikimedia",
		ExternalID:        extID,
		OriginalSource:    "wikimedia",
		Title:             providers.StrPtr(title),
		Description:       providers.StrPtr(desc),
		ThumbnailURL:      thumb,
		PreviewURL:        thumb,
		OriginalURL:       info.URL,
		SourcePageURL:     pageURL,
		Width:             providers.IntPtr(info.Width),
		Height:            providers.IntPtr(info.Height),
		AspectRatio:       providers.AspectPtr(info.Width, info.Height),
		Format:            providers.StrPtr(format),
		MimeType:          providers.StrPtr(info.Mime),
		FileSize:          providers.Int64Ptr(info.Size),
		AuthorID:          providers.StrPtr(artist),
		AuthorName:        providers.StrPtr(artist),
		Tags:              []string{},
		CategoryIDs:       []string{},
		License:           lic,
		SourceHash:        providers.StrPtr(info.SHA1),
		Maturity:          "safe",
		PublicationStatus: "published",
		Variants:          []providers.AssetVariant{},
		Capabilities:      providers.ExternalCapabilities(true, true, lic.ModificationsAllowed == "allowed" || lic.ModificationsAllowed == "share_alike"),
		FetchedAt:         providers.NowRFC3339(),
	}
}

func extMetaString(meta map[string]extMetadataItem, key string) string {
	item, ok := meta[key]
	if !ok || item.Value == nil {
		return ""
	}
	switch v := item.Value.(type) {
	case string:
		return v
	default:
		return fmt.Sprint(v)
	}
}

func isSupportedImageMime(mime string) bool {
	m := strings.ToLower(strings.TrimSpace(mime))
	return strings.HasPrefix(m, "image/") && !strings.Contains(m, "tiff")
}

func formatFromMime(mime string) string {
	switch strings.ToLower(strings.TrimSpace(mime)) {
	case "image/jpeg":
		return "jpeg"
	case "image/png":
		return "png"
	case "image/webp":
		return "webp"
	case "image/gif":
		return "gif"
	case "image/svg+xml":
		return "svg"
	default:
		return strings.TrimPrefix(strings.ToLower(mime), "image/")
	}
}
