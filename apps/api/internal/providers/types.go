package providers

import (
	"context"

	"github.com/mayskiiyy/framebase/apps/api/internal/licensing"
)

type FilterMode string

const (
	FilterNative      FilterMode = "native"
	FilterPost        FilterMode = "post"
	FilterUnsupported FilterMode = "unsupported"
)

type Capabilities struct {
	Search         bool                  `json:"search"`
	Similar        bool                  `json:"similar"`
	VisualSearch   bool                  `json:"visualSearch"`
	Random         bool                  `json:"random"`
	Trending       bool                  `json:"trending"`
	FilterSupport  map[string]FilterMode `json:"filterSupport"`
	CanDirectEmbed bool                  `json:"canDirectEmbed"`
	CanDownload    bool                  `json:"canDownload"`
}

type ProviderInfo struct {
	ID           string       `json:"id"`
	Name         string       `json:"name"`
	Enabled      bool         `json:"enabled"`
	Approved     bool         `json:"approved"`
	Weight       int          `json:"weight"`
	Capabilities Capabilities `json:"capabilities"`
}

type AssetCapabilities struct {
	View           bool `json:"view"`
	Download       bool `json:"download"`
	Resize         bool `json:"resize"`
	Convert        bool `json:"convert"`
	Modify         bool `json:"modify"`
	CacheMetadata  bool `json:"cacheMetadata"`
	CacheMedia     bool `json:"cacheMedia"`
	AIAnalysis     bool `json:"aiAnalysis"`
	DirectURL      bool `json:"directUrl"`
}

type AssetVariant struct {
	Label  string `json:"label"`
	URL    string `json:"url"`
	Width  *int   `json:"width"`
	Height *int   `json:"height"`
	Format string `json:"format,omitempty"`
}

type ImageAsset struct {
	ID                  string                `json:"id"`
	Provider            string                `json:"provider"`
	ExternalID          string                `json:"externalId"`
	OriginalSource      string                `json:"originalSource"`
	OwnerUserID         *string               `json:"ownerUserId"`
	Title               *string               `json:"title"`
	Description         *string               `json:"description"`
	AltText             *string               `json:"altText"`
	DescriptionLanguage *string               `json:"descriptionLanguage"`
	ThumbnailURL        string                `json:"thumbnailUrl"`
	PreviewURL          string                `json:"previewUrl"`
	OriginalURL         string                `json:"originalUrl"`
	SourcePageURL       string                `json:"sourcePageUrl"`
	Width               *int                  `json:"width"`
	Height              *int                  `json:"height"`
	AspectRatio         *float64              `json:"aspectRatio"`
	Format              *string               `json:"format"`
	MimeType            *string               `json:"mimeType"`
	FileSize            *int64                `json:"fileSize"`
	AuthorID            *string               `json:"authorId"`
	AuthorName          *string               `json:"authorName"`
	AuthorURL           *string               `json:"authorUrl"`
	Tags                []string              `json:"tags"`
	CategoryIDs         []string              `json:"categoryIds"`
	License             licensing.LicenseInfo `json:"license"`
	SourceHash          *string               `json:"sourceHash"`
	PublishedAt         *string               `json:"publishedAt"`
	CreatedAt           *string               `json:"createdAt"`
	UpdatedAt           *string               `json:"updatedAt"`
	Maturity            string                `json:"maturity"`
	PublicationStatus   string                `json:"publicationStatus"`
	Variants            []AssetVariant        `json:"variants"`
	Capabilities        AssetCapabilities     `json:"capabilities"`
	Provenance          map[string]any        `json:"provenance,omitempty"`
	FetchedAt           string                `json:"fetchedAt"`
}

type AuthorProfile struct {
	ID         string  `json:"id"`
	Provider   string  `json:"provider"`
	Name       string  `json:"name"`
	Username   *string `json:"username"`
	ProfileURL *string `json:"profileUrl"`
	AvatarURL  *string `json:"avatarUrl"`
	Bio        *string `json:"bio"`
	IsNative   bool    `json:"isNative"`
}

type SearchRequest struct {
	Query       string
	Cursor      string
	Limit       int
	MediaType   string
	Orientation string
	License     string
	Commercial  string
	Format      string
	Color       string
	Sort        string
	SafeSearch  bool
	Providers   []string
}

type SearchResult struct {
	Items      []ImageAsset
	NextCursor string
	HasMore    bool
}

type Provider interface {
	ID() string
	Name() string
	Weight() int
	Capabilities() Capabilities
	Search(ctx context.Context, req SearchRequest) (SearchResult, error)
	GetAsset(ctx context.Context, externalID string) (*ImageAsset, error)
	GetAuthor(ctx context.Context, authorID string) (*AuthorProfile, error)
	SearchAuthorAssets(ctx context.Context, authorID string, cursor string, limit int) (SearchResult, error)
	ResolveDownload(ctx context.Context, externalID string) (string, error)
	Health(ctx context.Context) error
}
