package authors

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"net/url"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/mayskiiyy/framebase/apps/api/internal/auth"
	"github.com/mayskiiyy/framebase/apps/api/internal/licensing"
	"github.com/mayskiiyy/framebase/apps/api/internal/providers"
	"github.com/mayskiiyy/framebase/apps/api/internal/search"
)

type Handler struct {
	db       *sql.DB
	registry *providers.Registry
	search   *search.Service
}

func NewHandler(db *sql.DB, registry *providers.Registry, searchSvc *search.Service) *Handler {
	return &Handler{
		db:       db,
		registry: registry,
		search:   searchSvc,
	}
}

func (h *Handler) GetAuthor(w http.ResponseWriter, r *http.Request) {
	rawID := chi.URLParam(r, "id")
	provider, authorKey := parseAuthorParam(rawID)

	if provider == "native" {
		var (
			userID, username, displayName, bio, location, website, avatarURL, coverURL string
			photoCount, followerCount                                                  int
		)
		err := h.db.QueryRowContext(r.Context(), `
			SELECT u.id, u.username, u.display_name,
			       COALESCE(ap.bio, ''), COALESCE(ap.location, ''), COALESCE(ap.website, ''),
			       COALESCE(ap.avatar_url, ''), COALESCE(ap.cover_url, '')
			FROM users u
			LEFT JOIN author_profiles ap ON ap.user_id = u.id
			WHERE u.username = ? OR u.id = ?
			LIMIT 1`, authorKey, authorKey,
		).Scan(&userID, &username, &displayName, &bio, &location, &website, &avatarURL, &coverURL)
		if err != nil {
			writeError(w, http.StatusNotFound, "author_not_found", "author not found")
			return
		}
		_ = h.db.QueryRowContext(r.Context(), `SELECT COUNT(*) FROM assets WHERE provider = 'native' AND owner_user_id = ? AND publication_status = 'published'`, userID).Scan(&photoCount)
		_ = h.db.QueryRowContext(r.Context(), `SELECT COUNT(*) FROM author_follows WHERE target_author_key = ?`, "native:"+username).Scan(&followerCount)

		isFollowing := false
		if p, ok := auth.PrincipalFromContext(r.Context()); ok {
			var c int
			_ = h.db.QueryRowContext(r.Context(), `SELECT COUNT(*) FROM author_follows WHERE follower_user_id = ? AND target_author_key = ?`, p.ID, "native:"+username).Scan(&c)
			isFollowing = c > 0
		}

		writeJSON(w, http.StatusOK, map[string]any{
			"id":             "native:" + username,
			"provider":       "native",
			"username":       username,
			"displayName":    displayName,
			"bio":            bio,
			"location":       location,
			"website":        website,
			"avatarUrl":      avatarURL,
			"coverUrl":       coverURL,
			"isNative":       true,
			"publishedCount": photoCount,
			"followerCount":  followerCount,
			"following":      isFollowing,
		})
		return
	}

	entry, found := h.registry.Get(provider)
	if !found || !entry.Enabled || !entry.Approved {
		writeError(w, http.StatusNotFound, "author_not_found", "provider or author unavailable")
		return
	}
	profile, err := entry.Adapter.GetAuthor(r.Context(), authorKey)
	if err != nil {
		writeError(w, http.StatusNotFound, "author_not_found", "author not found")
		return
	}
	var followerCount int
	canonicalKey := provider + ":" + authorKey
	_ = h.db.QueryRowContext(r.Context(), `SELECT COUNT(*) FROM author_follows WHERE target_author_key = ?`, canonicalKey).Scan(&followerCount)

	isFollowing := false
	if p, ok := auth.PrincipalFromContext(r.Context()); ok {
		var c int
		_ = h.db.QueryRowContext(r.Context(), `SELECT COUNT(*) FROM author_follows WHERE follower_user_id = ? AND target_author_key = ?`, p.ID, canonicalKey).Scan(&c)
		isFollowing = c > 0
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"id":            canonicalKey,
		"provider":      provider,
		"username":      profile.Username,
		"displayName":   profile.Name,
		"bio":           profile.Bio,
		"profileUrl":    profile.ProfileURL,
		"isNative":      false,
		"followerCount": followerCount,
		"following":     isFollowing,
	})
}

func (h *Handler) GetAuthorAssets(w http.ResponseWriter, r *http.Request) {
	rawID := chi.URLParam(r, "id")
	provider, authorKey := parseAuthorParam(rawID)
	cursor := r.URL.Query().Get("cursor")

	if provider == "native" {
		var userID, username, displayName string
		if err := h.db.QueryRowContext(r.Context(), `SELECT id, username, display_name FROM users WHERE username = ? OR id = ? LIMIT 1`, authorKey, authorKey).Scan(&userID, &username, &displayName); err != nil {
			writeError(w, http.StatusNotFound, "author_not_found", "author not found")
			return
		}
		rows, err := h.db.QueryContext(r.Context(), `
			SELECT id, external_id, title, description, alt_text,
			       thumbnail_url, preview_url, original_url, source_page_url,
			       width, height, aspect_ratio, format, license_code, COALESCE(license_url, '')
			FROM assets
			WHERE provider = 'native' AND owner_user_id = ? AND publication_status = 'published'
			ORDER BY published_at DESC LIMIT 24`, userID,
		)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "db_error", "failed to load author assets")
			return
		}
		defer func() { _ = rows.Close() }()
		items := make([]map[string]any, 0)
		for rows.Next() {
			var id, extID, thumb, preview, orig, page, licCode, licURL string
			var title, desc, alt, format sql.NullString
			var width, height sql.NullInt64
			var aspect sql.NullFloat64
			if rows.Scan(&id, &extID, &title, &desc, &alt, &thumb, &preview, &orig, &page, &width, &height, &aspect, &format, &licCode, &licURL) == nil {
				lic := licensing.Resolve(licCode, "", licURL)
				items = append(items, map[string]any{
					"id":                id,
					"provider":          "native",
					"externalId":        extID,
					"originalSource":    "framebase",
					"title":             title.String,
					"description":       desc.String,
					"altText":           alt.String,
					"thumbnailUrl":      thumb,
					"previewUrl":        preview,
					"originalUrl":       orig,
					"sourcePageUrl":     page,
					"width":             width.Int64,
					"height":            height.Int64,
					"aspectRatio":       aspect.Float64,
					"format":            format.String,
					"authorId":          username,
					"authorName":        displayName,
					"license":           lic,
					"maturity":          "safe",
					"publicationStatus": "published",
				})
			}
		}
		writeJSON(w, http.StatusOK, map[string]any{"items": items, "hasMore": false, "nextCursor": nil})
		return
	}

	entry, found := h.registry.Get(provider)
	if !found || !entry.Enabled || !entry.Approved {
		writeError(w, http.StatusNotFound, "author_not_found", "provider unavailable")
		return
	}
	res, err := entry.Adapter.SearchAuthorAssets(r.Context(), authorKey, cursor, 20)
	if err != nil {
		sRes, sErr := h.search.Search(r.Context(), providers.SearchRequest{
			Query:      authorKey,
			Cursor:     cursor,
			Limit:      20,
			SafeSearch: true,
			Providers:  []string{provider},
		}, "author-assets")
		if sErr != nil {
			writeError(w, http.StatusBadGateway, "upstream_error", "failed to fetch author assets")
			return
		}
		writeJSON(w, http.StatusOK, sRes)
		return
	}
	var nextPtr *string
	if res.HasMore && res.NextCursor != "" {
		nextPtr = &res.NextCursor
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"items":      res.Items,
		"hasMore":    res.HasMore,
		"nextCursor": nextPtr,
	})
}

func (h *Handler) Follow(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	rawID := chi.URLParam(r, "authorId")
	provider, authorKey := parseAuthorParam(rawID)
	canonical := provider + ":" + authorKey
	if _, err := h.db.ExecContext(r.Context(),
		`INSERT OR IGNORE INTO author_follows (follower_user_id, target_author_key, target_provider, target_name) VALUES (?, ?, ?, ?)`,
		p.ID, canonical, provider, authorKey,
	); err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to follow author")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"following": true, "authorId": canonical})
}

func (h *Handler) Unfollow(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	rawID := chi.URLParam(r, "authorId")
	provider, authorKey := parseAuthorParam(rawID)
	canonical := provider + ":" + authorKey
	if _, err := h.db.ExecContext(r.Context(),
		`DELETE FROM author_follows WHERE follower_user_id = ? AND target_author_key = ?`,
		p.ID, canonical,
	); err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to unfollow author")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"following": false, "authorId": canonical})
}

func (h *Handler) ListFollowing(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	rows, err := h.db.QueryContext(r.Context(), `
		SELECT target_author_key, target_provider, target_name, created_at
		FROM author_follows WHERE follower_user_id = ? ORDER BY created_at DESC`, p.ID,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to load following list")
		return
	}
	defer func() { _ = rows.Close() }()

	type followItem struct {
		AuthorID string `json:"authorId"`
		Provider string `json:"provider"`
		Name     string `json:"name"`
		Since    string `json:"since"`
	}
	items := make([]followItem, 0)
	for rows.Next() {
		var it followItem
		if rows.Scan(&it.AuthorID, &it.Provider, &it.Name, &it.Since) == nil {
			items = append(items, it)
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"following": items})
}

func (h *Handler) Feed(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	rows, err := h.db.QueryContext(r.Context(), `
		SELECT target_author_key, target_provider, target_name
		FROM author_follows WHERE follower_user_id = ? ORDER BY created_at DESC LIMIT 6`, p.ID,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to load following feed")
		return
	}
	defer func() { _ = rows.Close() }()

	type followTarget struct {
		provider string
		name     string
	}
	var targets []followTarget
	for rows.Next() {
		var key, prov, name string
		if rows.Scan(&key, &prov, &name) == nil && name != "" {
			targets = append(targets, followTarget{provider: prov, name: name})
		}
	}
	if len(targets) == 0 {
		writeJSON(w, http.StatusOK, map[string]any{"items": []any{}, "hasMore": false, "nextCursor": nil})
		return
	}

	items := make([]providers.ImageAsset, 0, 24)
	for _, t := range targets {
		entry, ok := h.registry.Get(t.provider)
		if !ok || !entry.Enabled || !entry.Approved {
			continue
		}
		res, err := entry.Adapter.SearchAuthorAssets(r.Context(), t.name, "", 12)
		if err == nil {
			items = append(items, res.Items...)
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"items":      items,
		"hasMore":    false,
		"nextCursor": nil,
	})
}

func parseAuthorParam(raw string) (string, string) {
	if unescaped, err := url.PathUnescape(raw); err == nil {
		raw = unescaped
	}
	trimmed := strings.TrimSpace(raw)
	if strings.HasPrefix(trimmed, "@") {
		return "native", strings.TrimPrefix(trimmed, "@")
	}
	if idx := strings.IndexByte(trimmed, ':'); idx > 0 && idx < len(trimmed)-1 {
		return trimmed[:idx], trimmed[idx+1:]
	}
	return "native", trimmed
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, map[string]any{
		"error": map[string]string{
			"code":    code,
			"message": message,
		},
	})
}
