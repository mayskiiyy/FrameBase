package native

import (
	"context"
	"database/sql"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/mayskiiyy/framebase/apps/api/internal/licensing"
	"github.com/mayskiiyy/framebase/apps/api/internal/providers"
)

type Adapter struct {
	db *sql.DB
}

func New(db *sql.DB) *Adapter {
	return &Adapter{db: db}
}

func (a *Adapter) ID() string   { return "native" }
func (a *Adapter) Name() string { return "Framebase" }
func (a *Adapter) Weight() int  { return 15 }

func (a *Adapter) Capabilities() providers.Capabilities {
	return providers.Capabilities{
		Search:         true,
		Similar:        true,
		VisualSearch:   false,
		Random:         true,
		Trending:       true,
		CanDirectEmbed: true,
		CanDownload:    true,
		FilterSupport: map[string]providers.FilterMode{
			"mediaType":   providers.FilterNative,
			"orientation": providers.FilterNative,
			"license":     providers.FilterNative,
			"format":      providers.FilterNative,
			"sort":        providers.FilterNative,
		},
	}
}

func (a *Adapter) Search(ctx context.Context, req providers.SearchRequest) (providers.SearchResult, error) {
	limit := req.Limit
	if limit <= 0 || limit > 30 {
		limit = 20
	}
	offset := 0
	if req.Cursor != "" {
		if n, err := strconv.Atoi(req.Cursor); err == nil && n >= 0 {
			offset = n
		}
	}

	var args []any
	var where []string
	where = append(where, "a.provider = 'native'", "a.publication_status = 'published'")
	if req.SafeSearch {
		where = append(where, "a.maturity = 'safe'")
	}

	joinClause := "LEFT JOIN native_photos np ON np.asset_id = a.id"
	q := strings.TrimSpace(req.Query)
	if q != "" {
		ftsQuery := buildFTSQuery(q)
		if ftsQuery != "" {
			joinClause = "INNER JOIN native_assets_fts f ON f.asset_id = a.id LEFT JOIN native_photos np ON np.asset_id = a.id"
			where = append(where, "native_assets_fts MATCH ?")
			args = append(args, ftsQuery)
		}
	}

	query := fmt.Sprintf(`
		SELECT a.id, a.external_id, a.owner_user_id, a.title, a.description, a.alt_text,
		       a.thumbnail_url, a.preview_url, a.original_url, a.source_page_url,
		       a.width, a.height, a.aspect_ratio, a.format, a.mime_type, a.file_size,
		       a.author_id, a.license_code, COALESCE(a.license_url, ''), a.maturity,
		       a.published_at, COALESCE(np.tags_text, '')
		FROM assets a
		%s
		WHERE %s
		ORDER BY a.published_at DESC, a.created_at DESC
		LIMIT ? OFFSET ?`, joinClause, strings.Join(where, " AND "))

	args = append(args, limit+1, offset)
	rows, err := a.db.QueryContext(ctx, query, args...)
	if err != nil {
		return providers.SearchResult{}, err
	}
	defer func() { _ = rows.Close() }()

	var items []providers.ImageAsset
	now := time.Now().UTC().Format(time.RFC3339)

	for rows.Next() {
		var (
			id, extID, thumb, preview, orig, page, licCode, licURL, maturity, tagsText string
			ownerID, title, desc, alt, format, mime, authorID, pubAt                   sql.NullString
			width, height                                                              sql.NullInt64
			aspect                                                                     sql.NullFloat64
			fileSize                                                                   sql.NullInt64
		)
		if err := rows.Scan(
			&id, &extID, &ownerID, &title, &desc, &alt,
			&thumb, &preview, &orig, &page,
			&width, &height, &aspect, &format, &mime, &fileSize,
			&authorID, &licCode, &licURL, &maturity, &pubAt, &tagsText,
		); err != nil {
			return providers.SearchResult{}, err
		}

		lic := licensing.Resolve(licCode, "", licURL)
		item := providers.ImageAsset{
			ID:                id,
			Provider:          "native",
			ExternalID:        extID,
			OriginalSource:    "framebase",
			OwnerUserID:       nullStr(ownerID),
			Title:             nullStr(title),
			Description:       nullStr(desc),
			AltText:           nullStr(alt),
			ThumbnailURL:      thumb,
			PreviewURL:        preview,
			OriginalURL:       orig,
			SourcePageURL:     page,
			Width:             nullInt(width),
			Height:            nullInt(height),
			AspectRatio:       nullFloat(aspect),
			Format:            nullStr(format),
			MimeType:          nullStr(mime),
			FileSize:          nullInt64(fileSize),
			AuthorID:          nullStr(authorID),
			Tags:              splitTags(tagsText),
			CategoryIDs:       []string{},
			License:           lic,
			PublishedAt:       nullStr(pubAt),
			Maturity:          maturity,
			PublicationStatus: "published",
			Variants:          []providers.AssetVariant{},
			Capabilities: providers.AssetCapabilities{
				View:          true,
				Download:      true,
				Resize:        true,
				Convert:       true,
				Modify:        lic.ModificationsAllowed == "allowed" || lic.ModificationsAllowed == "share_alike",
				CacheMetadata: true,
				CacheMedia:    true,
				AIAnalysis:    true,
				DirectURL:     true,
			},
			FetchedAt: now,
		}
		items = append(items, item)
	}

	hasMore := false
	nextCursor := ""
	if len(items) > limit {
		hasMore = true
		items = items[:limit]
		nextCursor = strconv.Itoa(offset + limit)
	}

	return providers.SearchResult{
		Items:      items,
		NextCursor: nextCursor,
		HasMore:    hasMore,
	}, nil
}

func (a *Adapter) GetAsset(ctx context.Context, externalID string) (*providers.ImageAsset, error) {
	var (
		id, extID, thumb, preview, orig, page, licCode, licURL, maturity, tagsText string
		ownerID, title, desc, alt, format, mime, authorID, pubAt                   sql.NullString
		width, height                                                              sql.NullInt64
		aspect                                                                     sql.NullFloat64
		fileSize                                                                   sql.NullInt64
	)
	err := a.db.QueryRowContext(ctx, `
		SELECT a.id, a.external_id, a.owner_user_id, a.title, a.description, a.alt_text,
		       a.thumbnail_url, a.preview_url, a.original_url, a.source_page_url,
		       a.width, a.height, a.aspect_ratio, a.format, a.mime_type, a.file_size,
		       a.author_id, a.license_code, COALESCE(a.license_url, ''), a.maturity,
		       a.published_at, COALESCE(np.tags_text, '')
		FROM assets a
		LEFT JOIN native_photos np ON np.asset_id = a.id
		WHERE a.provider = 'native' AND a.publication_status = 'published' AND (a.id = ? OR a.external_id = ?)
		LIMIT 1`, "native:"+externalID, externalID,
	).Scan(
		&id, &extID, &ownerID, &title, &desc, &alt,
		&thumb, &preview, &orig, &page,
		&width, &height, &aspect, &format, &mime, &fileSize,
		&authorID, &licCode, &licURL, &maturity, &pubAt, &tagsText,
	)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, providers.ErrAssetNotFound
		}
		return nil, err
	}
	lic := licensing.Resolve(licCode, "", licURL)
	return &providers.ImageAsset{
		ID:                id,
		Provider:          "native",
		ExternalID:        extID,
		OriginalSource:    "framebase",
		OwnerUserID:       nullStr(ownerID),
		Title:             nullStr(title),
		Description:       nullStr(desc),
		AltText:           nullStr(alt),
		ThumbnailURL:      thumb,
		PreviewURL:        preview,
		OriginalURL:       orig,
		SourcePageURL:     page,
		Width:             nullInt(width),
		Height:            nullInt(height),
		AspectRatio:       nullFloat(aspect),
		Format:            nullStr(format),
		MimeType:          nullStr(mime),
		FileSize:          nullInt64(fileSize),
		AuthorID:          nullStr(authorID),
		AuthorName:        nullStr(authorID),
		Tags:              splitTags(tagsText),
		CategoryIDs:       []string{},
		License:           lic,
		PublishedAt:       nullStr(pubAt),
		Maturity:          maturity,
		PublicationStatus: "published",
		Variants:          []providers.AssetVariant{},
		Capabilities: providers.AssetCapabilities{
			View:          true,
			Download:      true,
			Resize:        true,
			Convert:       true,
			Modify:        lic.ModificationsAllowed == "allowed" || lic.ModificationsAllowed == "share_alike",
			CacheMetadata: true,
			CacheMedia:    true,
			AIAnalysis:    true,
			DirectURL:     true,
		},
		FetchedAt: time.Now().UTC().Format(time.RFC3339),
	}, nil
}

func (a *Adapter) GetAuthor(ctx context.Context, authorID string) (*providers.AuthorProfile, error) {
	var displayName, username string
	err := a.db.QueryRowContext(ctx,
		`SELECT display_name, username FROM users WHERE id = ? OR username = ? LIMIT 1`,
		authorID, authorID,
	).Scan(&displayName, &username)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, providers.ErrAssetNotFound
		}
		return nil, err
	}
	return &providers.AuthorProfile{
		ID:       authorID,
		Provider: "native",
		Name:     displayName,
		Username: &username,
		IsNative: true,
	}, nil
}

func (a *Adapter) SearchAuthorAssets(ctx context.Context, authorID string, cursor string, limit int) (providers.SearchResult, error) {
	return providers.SearchResult{}, providers.ErrUnsupported
}

func (a *Adapter) ResolveDownload(ctx context.Context, externalID string) (string, error) {
	var orig string
	err := a.db.QueryRowContext(ctx,
		`SELECT original_url FROM assets WHERE provider = 'native' AND (id = ? OR external_id = ?) AND publication_status = 'published' LIMIT 1`,
		externalID, externalID,
	).Scan(&orig)
	if err != nil {
		if err == sql.ErrNoRows {
			return "", providers.ErrAssetNotFound
		}
		return "", err
	}
	return orig, nil
}

func (a *Adapter) Health(ctx context.Context) error {
	var n int
	return a.db.QueryRowContext(ctx, "SELECT 1").Scan(&n)
}

func buildFTSQuery(raw string) string {
	fields := strings.Fields(raw)
	clean := make([]string, 0, len(fields))
	for _, f := range fields {
		var b strings.Builder
		for _, r := range f {
			if (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') || r > 127 {
				b.WriteRune(r)
			}
		}
		if b.Len() > 0 {
			clean = append(clean, `"`+b.String()+`"*`)
		}
	}
	return strings.Join(clean, " AND ")
}

func splitTags(s string) []string {
	if strings.TrimSpace(s) == "" {
		return []string{}
	}
	parts := strings.Split(s, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		t := strings.TrimSpace(p)
		if t != "" {
			out = append(out, t)
		}
	}
	return out
}

func nullStr(v sql.NullString) *string {
	if !v.Valid || v.String == "" {
		return nil
	}
	s := v.String
	return &s
}

func nullInt(v sql.NullInt64) *int {
	if !v.Valid || v.Int64 <= 0 {
		return nil
	}
	i := int(v.Int64)
	return &i
}

func nullInt64(v sql.NullInt64) *int64 {
	if !v.Valid || v.Int64 <= 0 {
		return nil
	}
	n := v.Int64
	return &n
}

func nullFloat(v sql.NullFloat64) *float64 {
	if !v.Valid || v.Float64 <= 0 {
		return nil
	}
	f := v.Float64
	return &f
}
