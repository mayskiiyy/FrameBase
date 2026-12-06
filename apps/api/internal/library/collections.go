package library

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/mayskiiyy/framebase/apps/api/internal/auth"
	"github.com/mayskiiyy/framebase/apps/api/internal/providers"
	"github.com/mayskiiyy/framebase/apps/api/internal/security"
)

type CollectionSummary struct {
	ID               string   `json:"id"`
	OwnerUserID      string   `json:"ownerUserId"`
	OwnerUsername    string   `json:"ownerUsername"`
	OwnerDisplayName string   `json:"ownerDisplayName"`
	Title            string   `json:"title"`
	Description      string   `json:"description"`
	Visibility       string   `json:"visibility"`
	Kind             string   `json:"kind"`
	CoverURL         string   `json:"coverUrl"`
	ItemCount        int      `json:"itemCount"`
	PreviewURLs      []string `json:"previewUrls"`
	IsOwner          bool     `json:"isOwner"`
	CreatedAt        string   `json:"createdAt"`
	UpdatedAt        string   `json:"updatedAt"`
}

type CollectionItemDTO struct {
	ID       string               `json:"id"`
	AssetID  string               `json:"assetId"`
	Asset    providers.ImageAsset `json:"asset"`
	Note     string               `json:"note"`
	Position int                  `json:"position"`
	PosX     float64              `json:"posX"`
	PosY     float64              `json:"posY"`
	Width    float64              `json:"width"`
	Height   float64              `json:"height"`
	ZIndex   int                  `json:"zIndex"`
	AddedAt  string               `json:"addedAt"`
}

type createCollectionReq struct {
	Title       string `json:"title"`
	Description string `json:"description"`
	Visibility  string `json:"visibility"`
	Kind        string `json:"kind"`
}

type updateCollectionReq struct {
	Title       *string `json:"title"`
	Description *string `json:"description"`
	Visibility  *string `json:"visibility"`
	Kind        *string `json:"kind"`
	CoverURL    *string `json:"coverUrl"`
}

type addCollectionItemReq struct {
	AssetID string                `json:"assetId"`
	Asset   *providers.ImageAsset `json:"asset"`
	Note    string                `json:"note"`
	PosX    *float64              `json:"posX"`
	PosY    *float64              `json:"posY"`
	Width   *float64              `json:"width"`
	Height  *float64              `json:"height"`
}

type updateCollectionItemReq struct {
	Note     *string  `json:"note"`
	Position *int     `json:"position"`
	PosX     *float64 `json:"posX"`
	PosY     *float64 `json:"posY"`
	Width    *float64 `json:"width"`
	Height   *float64 `json:"height"`
	ZIndex   *int     `json:"zIndex"`
}

func normalizeVisibility(v string) string {
	switch strings.ToLower(strings.TrimSpace(v)) {
	case "public":
		return "public"
	case "unlisted":
		return "unlisted"
	default:
		return "private"
	}
}

func normalizeKind(k string) string {
	if strings.EqualFold(strings.TrimSpace(k), "moodboard") {
		return "moodboard"
	}
	return "collection"
}

func (h *Handler) ListMyCollections(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	items, err := h.queryCollections(r.Context(), `
		SELECT c.id, c.owner_user_id, u.username, u.display_name,
		       c.title, c.description, c.visibility, c.kind, c.cover_url,
		       c.created_at, c.updated_at,
		       (SELECT COUNT(*) FROM collection_items ci WHERE ci.collection_id = c.id) AS item_count
		FROM collections c
		JOIN users u ON u.id = c.owner_user_id
		WHERE c.owner_user_id = ?
		ORDER BY c.updated_at DESC
		LIMIT 100`, p.ID, p.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to load collections")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *Handler) ListPublicCollections(w http.ResponseWriter, r *http.Request) {
	viewerID := ""
	if p, ok := auth.PrincipalFromContext(r.Context()); ok {
		viewerID = p.ID
	}
	items, err := h.queryCollections(r.Context(), `
		SELECT c.id, c.owner_user_id, u.username, u.display_name,
		       c.title, c.description, c.visibility, c.kind, c.cover_url,
		       c.created_at, c.updated_at,
		       (SELECT COUNT(*) FROM collection_items ci WHERE ci.collection_id = c.id) AS item_count
		FROM collections c
		JOIN users u ON u.id = c.owner_user_id
		WHERE c.visibility = 'public'
		ORDER BY c.updated_at DESC
		LIMIT 40`, viewerID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to load public collections")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *Handler) CreateCollection(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	var req createCollectionReq
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16*1024)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid request body")
		return
	}
	title := security.SanitizePlainText(req.Title, 100)
	if title == "" {
		writeError(w, http.StatusBadRequest, "invalid_title", "title is required")
		return
	}
	desc := security.SanitizePlainText(req.Description, 500)
	vis := normalizeVisibility(req.Visibility)
	kind := normalizeKind(req.Kind)
	id := newID("col")

	if _, err := h.db.ExecContext(r.Context(), `
		INSERT INTO collections (id, owner_user_id, title, description, visibility, kind)
		VALUES (?, ?, ?, ?, ?, ?)`,
		id, p.ID, title, desc, vis, kind,
	); err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to create collection")
		return
	}

	col, err := h.loadCollectionSummary(r.Context(), id, p.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to load collection")
		return
	}
	writeJSON(w, http.StatusCreated, col)
}

func (h *Handler) GetCollection(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	viewerID := ""
	if p, ok := auth.PrincipalFromContext(r.Context()); ok {
		viewerID = p.ID
	}
	col, err := h.loadCollectionSummary(r.Context(), id, viewerID)
	if err != nil {
		writeError(w, http.StatusNotFound, "collection_not_found", "collection not found")
		return
	}
	if col.Visibility == "private" && col.OwnerUserID != viewerID {
		writeError(w, http.StatusForbidden, "forbidden", "this collection is private")
		return
	}

	rows, err := h.db.QueryContext(r.Context(), `
		SELECT id, asset_id, asset_json, note, position, pos_x, pos_y, width, height, z_index, added_at
		FROM collection_items
		WHERE collection_id = ?
		ORDER BY position ASC, added_at ASC`, id,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to load collection items")
		return
	}
	defer func() { _ = rows.Close() }()

	items := make([]CollectionItemDTO, 0)
	for rows.Next() {
		var dto CollectionItemDTO
		var rawAsset string
		if rows.Scan(&dto.ID, &dto.AssetID, &rawAsset, &dto.Note, &dto.Position, &dto.PosX, &dto.PosY, &dto.Width, &dto.Height, &dto.ZIndex, &dto.AddedAt) == nil {
			if json.Unmarshal([]byte(rawAsset), &dto.Asset) == nil {
				items = append(items, dto)
			}
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"collection": col,
		"items":      items,
	})
}

func (h *Handler) UpdateCollection(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	id := chi.URLParam(r, "id")
	if !h.isCollectionOwner(r.Context(), id, p.ID) {
		writeError(w, http.StatusForbidden, "forbidden", "collection not found or access denied")
		return
	}
	var req updateCollectionReq
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16*1024)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid request body")
		return
	}
	if req.Title != nil {
		clean := security.SanitizePlainText(*req.Title, 100)
		if clean == "" {
			writeError(w, http.StatusBadRequest, "invalid_title", "title cannot be empty")
			return
		}
		_, _ = h.db.ExecContext(r.Context(), `UPDATE collections SET title = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`, clean, id)
	}
	if req.Description != nil {
		clean := security.SanitizePlainText(*req.Description, 500)
		_, _ = h.db.ExecContext(r.Context(), `UPDATE collections SET description = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`, clean, id)
	}
	if req.Visibility != nil {
		vis := normalizeVisibility(*req.Visibility)
		_, _ = h.db.ExecContext(r.Context(), `UPDATE collections SET visibility = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`, vis, id)
	}
	if req.Kind != nil {
		kind := normalizeKind(*req.Kind)
		_, _ = h.db.ExecContext(r.Context(), `UPDATE collections SET kind = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`, kind, id)
	}
	if req.CoverURL != nil {
		cover := strings.TrimSpace(*req.CoverURL)
		if cover == "" || isSafeAssetURL(cover) {
			_, _ = h.db.ExecContext(r.Context(), `UPDATE collections SET cover_url = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`, cover, id)
		}
	}

	col, err := h.loadCollectionSummary(r.Context(), id, p.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to load updated collection")
		return
	}
	writeJSON(w, http.StatusOK, col)
}

func (h *Handler) DeleteCollection(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	id := chi.URLParam(r, "id")
	res, err := h.db.ExecContext(r.Context(), `DELETE FROM collections WHERE id = ? AND owner_user_id = ?`, id, p.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to delete collection")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "collection_not_found", "collection not found")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"deleted": true, "id": id})
}

func (h *Handler) AddCollectionItem(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	colID := chi.URLParam(r, "id")
	if !h.isCollectionOwner(r.Context(), colID, p.ID) {
		writeError(w, http.StatusForbidden, "forbidden", "collection not found or access denied")
		return
	}
	var req addCollectionItemReq
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 48*1024)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid request body")
		return
	}
	targetID := strings.TrimSpace(req.AssetID)
	if targetID == "" && req.Asset != nil {
		targetID = req.Asset.ID
	}
	if targetID == "" {
		writeError(w, http.StatusBadRequest, "invalid_asset_id", "assetId is required")
		return
	}

	asset, encoded, err := h.resolveAndMarshalAsset(r.Context(), targetID, req.Asset)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_asset", err.Error())
		return
	}

	var count int
	_ = h.db.QueryRowContext(r.Context(), `SELECT COUNT(*) FROM collection_items WHERE collection_id = ?`, colID).Scan(&count)

	posX := float64((count % 4) * 280 + 24)
	posY := float64((count / 4) * 260 + 24)
	if req.PosX != nil {
		posX = *req.PosX
	}
	if req.PosY != nil {
		posY = *req.PosY
	}
	width := 250.0
	if req.Width != nil && *req.Width >= 80 && *req.Width <= 1200 {
		width = *req.Width
	}
	height := 220.0
	if asset.AspectRatio != nil && *asset.AspectRatio > 0.2 && *asset.AspectRatio < 5 {
		height = width / *asset.AspectRatio
		if height < 100 {
			height = 100
		} else if height > 600 {
			height = 600
		}
	}
	if req.Height != nil && *req.Height >= 80 && *req.Height <= 1200 {
		height = *req.Height
	}
	note := security.SanitizePlainText(req.Note, 300)
	itemID := newID("cit")

	if _, err := h.db.ExecContext(r.Context(), `
		INSERT INTO collection_items (id, collection_id, asset_id, asset_json, note, position, pos_x, pos_y, width, height, z_index)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT(collection_id, asset_id) DO UPDATE SET
			asset_json = excluded.asset_json,
			note = CASE WHEN excluded.note <> '' THEN excluded.note ELSE collection_items.note END`,
		itemID, colID, asset.ID, encoded, note, count, posX, posY, width, height, count+1,
	); err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to add item to collection")
		return
	}

	cover := asset.ThumbnailURL
	if cover == "" {
		cover = asset.PreviewURL
	}
	_, _ = h.db.ExecContext(r.Context(), `
		UPDATE collections
		SET cover_url = CASE WHEN cover_url = '' THEN ? ELSE cover_url END,
		    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
		WHERE id = ?`, cover, colID)

	var saved CollectionItemDTO
	var rawAsset string
	err = h.db.QueryRowContext(r.Context(), `
		SELECT id, asset_id, asset_json, note, position, pos_x, pos_y, width, height, z_index, added_at
		FROM collection_items
		WHERE collection_id = ? AND asset_id = ?`, colID, asset.ID,
	).Scan(&saved.ID, &saved.AssetID, &rawAsset, &saved.Note, &saved.Position, &saved.PosX, &saved.PosY, &saved.Width, &saved.Height, &saved.ZIndex, &saved.AddedAt)
	if err == nil {
		_ = json.Unmarshal([]byte(rawAsset), &saved.Asset)
	}
	writeJSON(w, http.StatusCreated, saved)
}

func (h *Handler) UpdateCollectionItem(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	colID := chi.URLParam(r, "id")
	itemID := unescapeParam(chi.URLParam(r, "itemId"))
	if !h.isCollectionOwner(r.Context(), colID, p.ID) {
		writeError(w, http.StatusForbidden, "forbidden", "collection not found or access denied")
		return
	}
	var req updateCollectionItemReq
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16*1024)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid request body")
		return
	}
	if req.Note != nil {
		_, _ = h.db.ExecContext(r.Context(), `UPDATE collection_items SET note = ? WHERE collection_id = ? AND (id = ? OR asset_id = ?)`, security.SanitizePlainText(*req.Note, 300), colID, itemID, itemID)
	}
	if req.Position != nil {
		_, _ = h.db.ExecContext(r.Context(), `UPDATE collection_items SET position = ? WHERE collection_id = ? AND (id = ? OR asset_id = ?)`, *req.Position, colID, itemID, itemID)
	}
	if req.PosX != nil {
		_, _ = h.db.ExecContext(r.Context(), `UPDATE collection_items SET pos_x = ? WHERE collection_id = ? AND (id = ? OR asset_id = ?)`, *req.PosX, colID, itemID, itemID)
	}
	if req.PosY != nil {
		_, _ = h.db.ExecContext(r.Context(), `UPDATE collection_items SET pos_y = ? WHERE collection_id = ? AND (id = ? OR asset_id = ?)`, *req.PosY, colID, itemID, itemID)
	}
	if req.Width != nil && *req.Width >= 80 && *req.Width <= 1200 {
		_, _ = h.db.ExecContext(r.Context(), `UPDATE collection_items SET width = ? WHERE collection_id = ? AND (id = ? OR asset_id = ?)`, *req.Width, colID, itemID, itemID)
	}
	if req.Height != nil && *req.Height >= 80 && *req.Height <= 1200 {
		_, _ = h.db.ExecContext(r.Context(), `UPDATE collection_items SET height = ? WHERE collection_id = ? AND (id = ? OR asset_id = ?)`, *req.Height, colID, itemID, itemID)
	}
	if req.ZIndex != nil {
		_, _ = h.db.ExecContext(r.Context(), `UPDATE collection_items SET z_index = ? WHERE collection_id = ? AND (id = ? OR asset_id = ?)`, *req.ZIndex, colID, itemID, itemID)
	}
	_, _ = h.db.ExecContext(r.Context(), `UPDATE collections SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`, colID)
	writeJSON(w, http.StatusOK, map[string]any{"updated": true})
}

func (h *Handler) DeleteCollectionItem(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	colID := chi.URLParam(r, "id")
	itemID := unescapeParam(chi.URLParam(r, "itemId"))
	if !h.isCollectionOwner(r.Context(), colID, p.ID) {
		writeError(w, http.StatusForbidden, "forbidden", "collection not found or access denied")
		return
	}
	res, err := h.db.ExecContext(r.Context(), `DELETE FROM collection_items WHERE collection_id = ? AND (id = ? OR asset_id = ?)`, colID, itemID, itemID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to remove item")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "item_not_found", "collection item not found")
		return
	}
	_, _ = h.db.ExecContext(r.Context(), `UPDATE collections SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`, colID)
	writeJSON(w, http.StatusOK, map[string]any{"deleted": true})
}

func (h *Handler) isCollectionOwner(ctx interface{ Value(any) any }, colID, userID string) bool {
	var owner string
	err := h.db.QueryRow(`SELECT owner_user_id FROM collections WHERE id = ?`, colID).Scan(&owner)
	return err == nil && owner == userID
}

func (h *Handler) loadCollectionSummary(ctx interface {
	Value(any) any
	Done() <-chan struct{}
	Err() error
}, colID, viewerID string) (CollectionSummary, error) {
	var s CollectionSummary
	err := h.db.QueryRow(`
		SELECT c.id, c.owner_user_id, u.username, u.display_name,
		       c.title, c.description, c.visibility, c.kind, c.cover_url,
		       c.created_at, c.updated_at,
		       (SELECT COUNT(*) FROM collection_items ci WHERE ci.collection_id = c.id) AS item_count
		FROM collections c
		JOIN users u ON u.id = c.owner_user_id
		WHERE c.id = ?`, colID,
	).Scan(&s.ID, &s.OwnerUserID, &s.OwnerUsername, &s.OwnerDisplayName, &s.Title, &s.Description, &s.Visibility, &s.Kind, &s.CoverURL, &s.CreatedAt, &s.UpdatedAt, &s.ItemCount)
	if err != nil {
		return s, err
	}
	s.IsOwner = viewerID != "" && s.OwnerUserID == viewerID
	s.PreviewURLs = h.loadPreviewURLs(s.ID)
	return s, nil
}

func (h *Handler) queryCollections(ctx interface {
	Value(any) any
	Done() <-chan struct{}
	Err() error
}, query string, viewerID string, args ...any) ([]CollectionSummary, error) {
	rows, err := h.db.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()

	items := make([]CollectionSummary, 0)
	for rows.Next() {
		var s CollectionSummary
		if rows.Scan(&s.ID, &s.OwnerUserID, &s.OwnerUsername, &s.OwnerDisplayName, &s.Title, &s.Description, &s.Visibility, &s.Kind, &s.CoverURL, &s.CreatedAt, &s.UpdatedAt, &s.ItemCount) == nil {
			s.IsOwner = viewerID != "" && s.OwnerUserID == viewerID
			items = append(items, s)
		}
	}
	for i := range items {
		items[i].PreviewURLs = h.loadPreviewURLs(items[i].ID)
	}
	return items, nil
}

func (h *Handler) loadPreviewURLs(colID string) []string {
	urls := make([]string, 0, 4)
	rows, err := h.db.Query(`SELECT asset_json FROM collection_items WHERE collection_id = ? ORDER BY position ASC, added_at ASC LIMIT 4`, colID)
	if err != nil {
		return urls
	}
	defer func() { _ = rows.Close() }()
	for rows.Next() {
		var raw string
		if rows.Scan(&raw) == nil {
			var asset providers.ImageAsset
			if json.Unmarshal([]byte(raw), &asset) == nil {
				u := asset.ThumbnailURL
				if u == "" {
					u = asset.PreviewURL
				}
				if u != "" {
					urls = append(urls, u)
				}
			}
		}
	}
	return urls
}

var _ = sql.ErrNoRows
