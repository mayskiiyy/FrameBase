package library

import (
	"encoding/json"
	"net/http"
	"net/url"

	"github.com/go-chi/chi/v5"
	"github.com/mayskiiyy/framebase/apps/api/internal/auth"
	"github.com/mayskiiyy/framebase/apps/api/internal/providers"
)

type favoritePayload struct {
	Asset *providers.ImageAsset `json:"asset"`
}

type syncFavoritesPayload struct {
	Items []providers.ImageAsset `json:"items"`
}

func (h *Handler) ListFavorites(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	rows, err := h.db.QueryContext(r.Context(), `
		SELECT asset_json
		FROM favorites
		WHERE user_id = ?
		ORDER BY created_at DESC
		LIMIT 500`, p.ID,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to load favorites")
		return
	}
	defer func() { _ = rows.Close() }()

	items := make([]providers.ImageAsset, 0)
	for rows.Next() {
		var raw string
		if rows.Scan(&raw) == nil {
			var asset providers.ImageAsset
			if json.Unmarshal([]byte(raw), &asset) == nil {
				items = append(items, asset)
			}
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *Handler) PutFavorite(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	assetID := unescapeParam(chi.URLParam(r, "assetId"))
	if assetID == "" {
		writeError(w, http.StatusBadRequest, "invalid_asset_id", "assetId is required")
		return
	}

	var req favoritePayload
	if r.Body != nil {
		_ = json.NewDecoder(http.MaxBytesReader(w, r.Body, 48*1024)).Decode(&req)
	}
	asset, encoded, err := h.resolveAndMarshalAsset(r.Context(), assetID, req.Asset)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_asset", err.Error())
		return
	}

	if _, err := h.db.ExecContext(r.Context(), `
		INSERT INTO favorites (user_id, asset_id, asset_json)
		VALUES (?, ?, ?)
		ON CONFLICT(user_id, asset_id) DO UPDATE SET
			asset_json = excluded.asset_json`,
		p.ID, asset.ID, encoded,
	); err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to save favorite")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"saved":   true,
		"assetId": asset.ID,
		"asset":   asset,
	})
}

func (h *Handler) DeleteFavorite(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	assetID := unescapeParam(chi.URLParam(r, "assetId"))
	if _, err := h.db.ExecContext(r.Context(), `DELETE FROM favorites WHERE user_id = ? AND asset_id = ?`, p.ID, assetID); err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to remove favorite")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"saved": false, "assetId": assetID})
}

func (h *Handler) SyncFavorites(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	var req syncFavoritesPayload
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2*1024*1024)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid request body")
		return
	}
	limit := len(req.Items)
	if limit > 200 {
		limit = 200
	}
	imported := 0
	for i := 0; i < limit; i++ {
		item := req.Items[i]
		if err := sanitizeAsset(&item); err != nil {
			continue
		}
		encoded, err := json.Marshal(item)
		if err != nil || len(encoded) > 32*1024 {
			continue
		}
		res, err := h.db.ExecContext(r.Context(), `
			INSERT OR IGNORE INTO favorites (user_id, asset_id, asset_json)
			VALUES (?, ?, ?)`,
			p.ID, item.ID, string(encoded),
		)
		if err == nil {
			if n, _ := res.RowsAffected(); n > 0 {
				imported++
			}
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"imported": imported})
}

func unescapeParam(raw string) string {
	if val, err := url.PathUnescape(raw); err == nil {
		return val
	}
	return raw
}
