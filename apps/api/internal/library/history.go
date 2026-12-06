package library

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/mayskiiyy/framebase/apps/api/internal/auth"
	"github.com/mayskiiyy/framebase/apps/api/internal/providers"
	"github.com/mayskiiyy/framebase/apps/api/internal/security"
)

type SearchHistoryEntry struct {
	ID          string         `json:"id"`
	Query       string         `json:"query"`
	Filters     map[string]any `json:"filters"`
	ResultCount int            `json:"resultCount"`
	CreatedAt   string         `json:"createdAt"`
}

type ViewHistoryEntry struct {
	AssetID  string               `json:"assetId"`
	Asset    providers.ImageAsset `json:"asset"`
	ViewedAt string               `json:"viewedAt"`
}

type DownloadHistoryEntry struct {
	ID        string               `json:"id"`
	AssetID   string               `json:"assetId"`
	Asset     providers.ImageAsset `json:"asset"`
	Format    string               `json:"format"`
	CreatedAt string               `json:"createdAt"`
}

type recordSearchReq struct {
	Query       string         `json:"query"`
	Filters     map[string]any `json:"filters"`
	ResultCount int            `json:"resultCount"`
}

type recordViewReq struct {
	AssetID string                `json:"assetId"`
	Asset   *providers.ImageAsset `json:"asset"`
}

type recordDownloadReq struct {
	AssetID string                `json:"assetId"`
	Asset   *providers.ImageAsset `json:"asset"`
	Format  string                `json:"format"`
}

func (h *Handler) saveHistoryEnabled(ctx context.Context, userID string) bool {
	var enabled int
	err := h.db.QueryRowContext(ctx, `SELECT save_history FROM user_settings WHERE user_id = ?`, userID).Scan(&enabled)
	if err != nil {
		return true
	}
	return enabled == 1
}

func (h *Handler) GetHistory(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}

	saveEnabled := h.saveHistoryEnabled(r.Context(), p.ID)

	searches := make([]SearchHistoryEntry, 0)
	if rows, err := h.db.QueryContext(r.Context(), `
		SELECT id, query, filters_json, result_count, created_at
		FROM search_history
		WHERE user_id = ?
		ORDER BY created_at DESC
		LIMIT 60`, p.ID,
	); err == nil {
		defer func() { _ = rows.Close() }()
		for rows.Next() {
			var entry SearchHistoryEntry
			var filtersRaw string
			if rows.Scan(&entry.ID, &entry.Query, &filtersRaw, &entry.ResultCount, &entry.CreatedAt) == nil {
				entry.Filters = map[string]any{}
				_ = json.Unmarshal([]byte(filtersRaw), &entry.Filters)
				searches = append(searches, entry)
			}
		}
	}

	views := make([]ViewHistoryEntry, 0)
	if rows, err := h.db.QueryContext(r.Context(), `
		SELECT asset_id, asset_json, viewed_at
		FROM view_history
		WHERE user_id = ?
		ORDER BY viewed_at DESC
		LIMIT 60`, p.ID,
	); err == nil {
		defer func() { _ = rows.Close() }()
		for rows.Next() {
			var entry ViewHistoryEntry
			var raw string
			if rows.Scan(&entry.AssetID, &raw, &entry.ViewedAt) == nil {
				if json.Unmarshal([]byte(raw), &entry.Asset) == nil {
					views = append(views, entry)
				}
			}
		}
	}

	downloads := make([]DownloadHistoryEntry, 0)
	if rows, err := h.db.QueryContext(r.Context(), `
		SELECT id, asset_id, asset_json, format, created_at
		FROM download_history
		WHERE user_id = ?
		ORDER BY created_at DESC
		LIMIT 60`, p.ID,
	); err == nil {
		defer func() { _ = rows.Close() }()
		for rows.Next() {
			var entry DownloadHistoryEntry
			var raw string
			if rows.Scan(&entry.ID, &entry.AssetID, &raw, &entry.Format, &entry.CreatedAt) == nil {
				if json.Unmarshal([]byte(raw), &entry.Asset) == nil {
					downloads = append(downloads, entry)
				}
			}
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"saveHistory": saveEnabled,
		"searches":    searches,
		"views":       views,
		"downloads":   downloads,
	})
}

func (h *Handler) RecordSearch(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	if !h.saveHistoryEnabled(r.Context(), p.ID) {
		writeJSON(w, http.StatusOK, map[string]any{"recorded": false, "reason": "disabled"})
		return
	}
	var req recordSearchReq
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8*1024)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid request body")
		return
	}
	cleanQuery := security.SanitizePlainText(req.Query, 200)
	if cleanQuery == "" {
		writeJSON(w, http.StatusOK, map[string]any{"recorded": false})
		return
	}
	filtersBytes := []byte("{}")
	if req.Filters != nil {
		if b, err := json.Marshal(req.Filters); err == nil && len(b) <= 2048 {
			filtersBytes = b
		}
	}

	_, _ = h.db.ExecContext(r.Context(), `DELETE FROM search_history WHERE user_id = ? AND query = ? AND filters_json = ?`, p.ID, cleanQuery, string(filtersBytes))
	_, err := h.db.ExecContext(r.Context(), `
		INSERT INTO search_history (id, user_id, query, filters_json, result_count)
		VALUES (?, ?, ?, ?, ?)`,
		newID("sh"), p.ID, cleanQuery, string(filtersBytes), req.ResultCount,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to save search history")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"recorded": true})
}

func (h *Handler) RecordView(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	if !h.saveHistoryEnabled(r.Context(), p.ID) {
		writeJSON(w, http.StatusOK, map[string]any{"recorded": false, "reason": "disabled"})
		return
	}
	var req recordViewReq
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 48*1024)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid request body")
		return
	}
	targetID := strings.TrimSpace(req.AssetID)
	if targetID == "" && req.Asset != nil {
		targetID = req.Asset.ID
	}
	asset, encoded, err := h.resolveAndMarshalAsset(r.Context(), targetID, req.Asset)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_asset", err.Error())
		return
	}
	if _, err := h.db.ExecContext(r.Context(), `
		INSERT INTO view_history (user_id, asset_id, asset_json, viewed_at)
		VALUES (?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
		ON CONFLICT(user_id, asset_id) DO UPDATE SET
			asset_json = excluded.asset_json,
			viewed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
		p.ID, asset.ID, encoded,
	); err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to save view history")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"recorded": true})
}

func (h *Handler) RecordDownload(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	if !h.saveHistoryEnabled(r.Context(), p.ID) {
		writeJSON(w, http.StatusOK, map[string]any{"recorded": false, "reason": "disabled"})
		return
	}
	var req recordDownloadReq
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 48*1024)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid request body")
		return
	}
	targetID := strings.TrimSpace(req.AssetID)
	if targetID == "" && req.Asset != nil {
		targetID = req.Asset.ID
	}
	asset, encoded, err := h.resolveAndMarshalAsset(r.Context(), targetID, req.Asset)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_asset", err.Error())
		return
	}
	format := security.SanitizePlainText(req.Format, 24)
	if format == "" && asset.Format != nil {
		format = *asset.Format
	}
	if _, err := h.db.ExecContext(r.Context(), `
		INSERT INTO download_history (id, user_id, asset_id, asset_json, format)
		VALUES (?, ?, ?, ?, ?)`,
		newID("dh"), p.ID, asset.ID, encoded, format,
	); err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to save download history")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"recorded": true})
}

func (h *Handler) DeleteSearchEntry(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	id := chi.URLParam(r, "id")
	_, err := h.db.ExecContext(r.Context(), `DELETE FROM search_history WHERE id = ? AND user_id = ?`, id, p.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to delete search history item")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"deleted": true})
}

func (h *Handler) ClearHistory(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	kind := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("type")))
	if kind == "" || kind == "all" || kind == "search" {
		_, _ = h.db.ExecContext(r.Context(), `DELETE FROM search_history WHERE user_id = ?`, p.ID)
	}
	if kind == "" || kind == "all" || kind == "view" {
		_, _ = h.db.ExecContext(r.Context(), `DELETE FROM view_history WHERE user_id = ?`, p.ID)
	}
	if kind == "" || kind == "all" || kind == "download" {
		_, _ = h.db.ExecContext(r.Context(), `DELETE FROM download_history WHERE user_id = ?`, p.ID)
	}
	writeJSON(w, http.StatusOK, map[string]any{"cleared": true, "type": kind})
}
