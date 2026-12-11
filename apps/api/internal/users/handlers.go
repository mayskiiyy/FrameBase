package users

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/mayskiiyy/framebase/apps/api/internal/auth"
	"github.com/mayskiiyy/framebase/apps/api/internal/security"
)

type Handler struct {
	db *sql.DB
}

func NewHandler(db *sql.DB) *Handler {
	return &Handler{db: db}
}

func (h *Handler) GetMe(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	var bio, location, website, avatarURL, coverURL string
	err := h.db.QueryRowContext(r.Context(), `
		SELECT COALESCE(ap.bio, ''), COALESCE(ap.location, ''), COALESCE(ap.website, ''),
		       COALESCE(ap.avatar_url, ''), COALESCE(ap.cover_url, '')
		FROM users u
		LEFT JOIN author_profiles ap ON ap.user_id = u.id
		WHERE u.id = ?`, p.ID,
	).Scan(&bio, &location, &website, &avatarURL, &coverURL)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to load profile")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"id":          p.ID,
		"email":       p.Email,
		"username":    p.Username,
		"displayName": p.DisplayName,
		"role":        p.Role,
		"bio":         bio,
		"location":    location,
		"website":     website,
		"avatarUrl":   avatarURL,
		"coverUrl":    coverURL,
	})
}

type updateMeRequest struct {
	DisplayName *string `json:"displayName"`
	Bio         *string `json:"bio"`
	Location    *string `json:"location"`
	Website     *string `json:"website"`
}

func (h *Handler) UpdateMe(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	var req updateMeRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 32*1024)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid request body")
		return
	}
	if req.DisplayName != nil {
		name := security.SanitizePlainText(*req.DisplayName, 80)
		if name != "" {
			_, _ = h.db.ExecContext(r.Context(), `UPDATE users SET display_name = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`, name, p.ID)
		}
	}
	if req.Bio != nil || req.Location != nil || req.Website != nil {
		_, _ = h.db.ExecContext(r.Context(), `INSERT OR IGNORE INTO author_profiles (user_id) VALUES (?)`, p.ID)
		if req.Bio != nil {
			_, _ = h.db.ExecContext(r.Context(), `UPDATE author_profiles SET bio = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE user_id = ?`, security.SanitizePlainText(*req.Bio, 500), p.ID)
		}
		if req.Location != nil {
			_, _ = h.db.ExecContext(r.Context(), `UPDATE author_profiles SET location = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE user_id = ?`, security.SanitizePlainText(*req.Location, 120), p.ID)
		}
		if req.Website != nil {
			site := strings.TrimSpace(*req.Website)
			if site == "" || strings.HasPrefix(site, "https://") || strings.HasPrefix(site, "http://") {
				_, _ = h.db.ExecContext(r.Context(), `UPDATE author_profiles SET website = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE user_id = ?`, site, p.ID)
			}
		}
	}
	h.GetMe(w, r)
}

func (h *Handler) GetSettings(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	_, _ = h.db.ExecContext(r.Context(), `INSERT OR IGNORE INTO user_settings (user_id) VALUES (?)`, p.ID)
	var (
		locale, theme, galleryMode, visibility string
		safeSearch, infScroll, saveHist        int
		allowRec, notifEnabled                 int
	)
	err := h.db.QueryRowContext(r.Context(), `
		SELECT locale, theme, gallery_mode, safe_search, infinite_scroll, save_history,
		       profile_visibility, allow_recommendations, notifications_enabled
		FROM user_settings WHERE user_id = ?`, p.ID,
	).Scan(&locale, &theme, &galleryMode, &safeSearch, &infScroll, &saveHist, &visibility, &allowRec, &notifEnabled)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to load settings")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"locale":               locale,
		"theme":                theme,
		"galleryMode":          galleryMode,
		"safeSearch":           safeSearch == 1,
		"infiniteScroll":       infScroll == 1,
		"saveHistory":          saveHist == 1,
		"profileVisibility":    visibility,
		"allowRecommendations": allowRec == 1,
		"notificationsEnabled": notifEnabled == 1,
	})
}

type updateSettingsRequest struct {
	Locale               *string `json:"locale"`
	Theme                *string `json:"theme"`
	GalleryMode          *string `json:"galleryMode"`
	SafeSearch           *bool   `json:"safeSearch"`
	InfiniteScroll       *bool   `json:"infiniteScroll"`
	SaveHistory          *bool   `json:"saveHistory"`
	ProfileVisibility    *string `json:"profileVisibility"`
	AllowRecommendations *bool   `json:"allowRecommendations"`
	NotificationsEnabled *bool   `json:"notificationsEnabled"`
}

func (h *Handler) UpdateSettings(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	var req updateSettingsRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16*1024)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid request body")
		return
	}
	_, _ = h.db.ExecContext(r.Context(), `INSERT OR IGNORE INTO user_settings (user_id) VALUES (?)`, p.ID)
	if req.Locale != nil && (*req.Locale == "en" || *req.Locale == "ru" || *req.Locale == "uk" || *req.Locale == "pl") {
		_, _ = h.db.ExecContext(r.Context(), `UPDATE user_settings SET locale = ? WHERE user_id = ?`, *req.Locale, p.ID)
	}
	if req.Theme != nil && (*req.Theme == "light" || *req.Theme == "dark" || *req.Theme == "system") {
		_, _ = h.db.ExecContext(r.Context(), `UPDATE user_settings SET theme = ? WHERE user_id = ?`, *req.Theme, p.ID)
	}
	if req.GalleryMode != nil && (*req.GalleryMode == "masonry" || *req.GalleryMode == "justified" || *req.GalleryMode == "grid") {
		_, _ = h.db.ExecContext(r.Context(), `UPDATE user_settings SET gallery_mode = ? WHERE user_id = ?`, *req.GalleryMode, p.ID)
	}
	if req.SafeSearch != nil {
		_, _ = h.db.ExecContext(r.Context(), `UPDATE user_settings SET safe_search = ? WHERE user_id = ?`, boolToInt(*req.SafeSearch), p.ID)
	}
	if req.InfiniteScroll != nil {
		_, _ = h.db.ExecContext(r.Context(), `UPDATE user_settings SET infinite_scroll = ? WHERE user_id = ?`, boolToInt(*req.InfiniteScroll), p.ID)
	}
	if req.SaveHistory != nil {
		_, _ = h.db.ExecContext(r.Context(), `UPDATE user_settings SET save_history = ? WHERE user_id = ?`, boolToInt(*req.SaveHistory), p.ID)
	}
	if req.ProfileVisibility != nil && (*req.ProfileVisibility == "public" || *req.ProfileVisibility == "private") {
		_, _ = h.db.ExecContext(r.Context(), `UPDATE user_settings SET profile_visibility = ? WHERE user_id = ?`, *req.ProfileVisibility, p.ID)
	}
	if req.AllowRecommendations != nil {
		_, _ = h.db.ExecContext(r.Context(), `UPDATE user_settings SET allow_recommendations = ? WHERE user_id = ?`, boolToInt(*req.AllowRecommendations), p.ID)
	}
	if req.NotificationsEnabled != nil {
		_, _ = h.db.ExecContext(r.Context(), `UPDATE user_settings SET notifications_enabled = ? WHERE user_id = ?`, boolToInt(*req.NotificationsEnabled), p.ID)
	}
	h.GetSettings(w, r)
}

func (h *Handler) ExportData(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	follows := make([]string, 0)
	if rows, err := h.db.QueryContext(r.Context(), `SELECT target_author_key FROM author_follows WHERE follower_user_id = ?`, p.ID); err == nil {
		defer func() { _ = rows.Close() }()
		for rows.Next() {
			var k string
			if rows.Scan(&k) == nil {
				follows = append(follows, k)
			}
		}
	}
	likes := make([]string, 0)
	if rows, err := h.db.QueryContext(r.Context(), `SELECT asset_id FROM likes WHERE user_id = ?`, p.ID); err == nil {
		defer func() { _ = rows.Close() }()
		for rows.Next() {
			var id string
			if rows.Scan(&id) == nil {
				likes = append(likes, id)
			}
		}
	}
	favorites := make([]string, 0)
	if rows, err := h.db.QueryContext(r.Context(), `SELECT asset_id FROM favorites WHERE user_id = ?`, p.ID); err == nil {
		defer func() { _ = rows.Close() }()
		for rows.Next() {
			var id string
			if rows.Scan(&id) == nil {
				favorites = append(favorites, id)
			}
		}
	}
	collections := make([]map[string]any, 0)
	if rows, err := h.db.QueryContext(r.Context(), `SELECT id, title, kind, visibility, created_at FROM collections WHERE owner_user_id = ?`, p.ID); err == nil {
		defer func() { _ = rows.Close() }()
		for rows.Next() {
			var cid, title, kind, vis, created string
			if rows.Scan(&cid, &title, &kind, &vis, &created) == nil {
				collections = append(collections, map[string]any{
					"id":         cid,
					"title":      title,
					"kind":       kind,
					"visibility": vis,
					"createdAt":  created,
				})
			}
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"user":        p,
		"following":   follows,
		"likes":       likes,
		"favorites":   favorites,
		"collections": collections,
	})
}

func (h *Handler) DeleteMe(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	if _, err := h.db.ExecContext(r.Context(), `DELETE FROM users WHERE id = ?`, p.ID); err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to delete account")
		return
	}
	http.SetCookie(w, &http.Cookie{
		Name:     auth.SessionCookieName,
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   -1,
	})
	writeJSON(w, http.StatusOK, map[string]any{"deleted": true})
}

func (h *Handler) GetLikes(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	assetIDs := make([]string, 0)
	if rows, err := h.db.QueryContext(r.Context(), `SELECT asset_id FROM likes WHERE user_id = ? ORDER BY created_at DESC LIMIT 500`, p.ID); err == nil {
		defer func() { _ = rows.Close() }()
		for rows.Next() {
			var id string
			if rows.Scan(&id) == nil {
				assetIDs = append(assetIDs, id)
			}
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"assetIds": assetIDs})
}

func (h *Handler) PutLike(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	assetID := chi.URLParam(r, "assetId")
	if _, err := h.db.ExecContext(r.Context(), `INSERT OR IGNORE INTO likes (user_id, asset_id) VALUES (?, ?)`, p.ID, assetID); err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to save like")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"liked": true, "assetId": assetID})
}

func (h *Handler) DeleteLike(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	assetID := chi.URLParam(r, "assetId")
	if _, err := h.db.ExecContext(r.Context(), `DELETE FROM likes WHERE user_id = ? AND asset_id = ?`, p.ID, assetID); err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to remove like")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"liked": false, "assetId": assetID})
}

func boolToInt(v bool) int {
	if v {
		return 1
	}
	return 0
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
