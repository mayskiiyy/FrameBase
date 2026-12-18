package moderation

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/mayskiiyy/framebase/apps/api/internal/auth"
	"github.com/mayskiiyy/framebase/apps/api/internal/search"
	"github.com/mayskiiyy/framebase/apps/api/internal/security"
	"github.com/mayskiiyy/framebase/apps/api/internal/uploads"
)

type Handler struct {
	db      *sql.DB
	search  *search.Service
	limiter *security.RateLimiter
}

func NewHandler(db *sql.DB, searchSvc *search.Service, limiter *security.RateLimiter) *Handler {
	return &Handler{
		db:      db,
		search:  searchSvc,
		limiter: limiter,
	}
}

type reportRequest struct {
	AssetID string `json:"assetId"`
	Reason  string `json:"reason"`
	Details string `json:"details"`
}

func (h *Handler) CreateReport(w http.ResponseWriter, r *http.Request) {
	ipKey := "report:" + security.ClientIP(r)
	if !h.limiter.Allow(ipKey, 5, time.Hour) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "report limit exceeded")
		return
	}
	var req reportRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16*1024)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid request body")
		return
	}
	reason := security.SanitizePlainText(req.Reason, 120)
	if req.AssetID == "" || reason == "" {
		writeError(w, http.StatusBadRequest, "validation_error", "assetId and reason are required")
		return
	}
	id, _, _ := auth.NewRandomToken(12)
	var reporterID sql.NullString
	if p, ok := auth.PrincipalFromContext(r.Context()); ok {
		reporterID = sql.NullString{String: p.ID, Valid: true}
	}
	_, err := h.db.ExecContext(r.Context(), `
		INSERT INTO reports (id, asset_id, reporter_user_id, reason, details)
		VALUES (?, ?, ?, ?, ?)`,
		id, req.AssetID, reporterID, reason, security.SanitizePlainText(req.Details, 1000),
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to submit report")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"id": id, "status": "open"})
}

func (h *Handler) Queue(w http.ResponseWriter, r *http.Request) {
	rows, err := h.db.QueryContext(r.Context(), `
		SELECT a.id, COALESCE(a.title, ''), COALESCE(a.description, ''), COALESCE(a.alt_text, ''),
		       a.thumbnail_url, a.preview_url, a.license_code, a.created_at,
		       COALESCE(u.username, ''), COALESCE(u.display_name, ''),
		       COALESCE(np.tags_text, '')
		FROM assets a
		LEFT JOIN users u ON u.id = a.owner_user_id
		LEFT JOIN native_photos np ON np.asset_id = a.id
		WHERE a.provider = 'native' AND a.publication_status = 'pending_review'
		ORDER BY a.created_at ASC`,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to load moderation queue")
		return
	}
	defer func() { _ = rows.Close() }()

	items := make([]map[string]any, 0)
	for rows.Next() {
		var id, title, desc, alt, thumb, prev, lic, createdAt, username, displayName, tags string
		if rows.Scan(&id, &title, &desc, &alt, &thumb, &prev, &lic, &createdAt, &username, &displayName, &tags) == nil {
			items = append(items, map[string]any{
				"id":          id,
				"title":       title,
				"description": desc,
				"altText":     alt,
				"thumbnailUrl": thumb,
				"previewUrl":  prev,
				"licenseCode": lic,
				"createdAt":   createdAt,
				"username":    username,
				"displayName": displayName,
				"tags":        tags,
			})
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

type resolveReportRequest struct {
	Status         string `json:"status"`
	ResolutionNote string `json:"resolutionNote"`
}

func (h *Handler) ResolveReport(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	id := chi.URLParam(r, "id")
	var req resolveReportRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8*1024)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid request body")
		return
	}
	status := req.Status
	if status != "resolved" && status != "dismissed" && status != "open" {
		writeError(w, http.StatusBadRequest, "invalid_status", "status must be open, resolved, or dismissed")
		return
	}
	note := security.SanitizePlainText(req.ResolutionNote, 400)
	res, err := h.db.ExecContext(r.Context(), `
		UPDATE reports
		SET status = ?,
		    resolved_by_user_id = ?,
		    resolution_note = ?,
		    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
		WHERE id = ?`, status, p.ID, note, id,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to update report")
		return
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		writeError(w, http.StatusNotFound, "report_not_found", "report not found")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"id":             id,
		"status":         status,
		"resolutionNote": note,
	})
}

func (h *Handler) ListReports(w http.ResponseWriter, r *http.Request) {
	rows, err := h.db.QueryContext(r.Context(), `
		SELECT id, asset_id, reason, details, status, COALESCE(resolution_note, ''), created_at, updated_at
		FROM reports ORDER BY created_at DESC LIMIT 100`,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to load reports")
		return
	}
	defer func() { _ = rows.Close() }()

	items := make([]map[string]any, 0)
	for rows.Next() {
		var id, assetID, reason, details, status, note, createdAt, updatedAt string
		if rows.Scan(&id, &assetID, &reason, &details, &status, &note, &createdAt, &updatedAt) == nil {
			items = append(items, map[string]any{
				"id":             id,
				"assetId":        assetID,
				"reason":         reason,
				"details":        details,
				"status":         status,
				"resolutionNote": note,
				"createdAt":      createdAt,
				"updatedAt":      updatedAt,
			})
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"reports": items})
}

func (h *Handler) Approve(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	id := chi.URLParam(r, "id")
	var ownerID, title string
	if err := h.db.QueryRowContext(r.Context(), `SELECT COALESCE(owner_user_id, ''), COALESCE(title, '') FROM assets WHERE id = ?`, id).Scan(&ownerID, &title); err != nil {
		writeError(w, http.StatusNotFound, "asset_not_found", "asset not found")
		return
	}
	_, err := h.db.ExecContext(r.Context(), `
		UPDATE assets
		SET publication_status = 'published',
		    published_at = COALESCE(published_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
		    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
		WHERE id = ?`, id,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to approve asset")
		return
	}
	_ = uploads.SyncFTS(r.Context(), h.db, id, true)
	h.recordDecision(r, id, p.ID, "approved", "")
	if ownerID != "" {
		h.notify(r, ownerID, "moderation_approved", "Photo approved", "Your photo \""+title+"\" is now published on Framebase.", "/image/"+id)
	}
	h.search.InvalidateCache(r.Context())
	writeJSON(w, http.StatusOK, map[string]any{"id": id, "publicationStatus": "published"})
}

type rejectRequest struct {
	Reason string `json:"reason"`
}

func (h *Handler) Reject(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	id := chi.URLParam(r, "id")
	var req rejectRequest
	_ = json.NewDecoder(http.MaxBytesReader(w, r.Body, 8*1024)).Decode(&req)
	reason := security.SanitizePlainText(req.Reason, 400)
	if reason == "" {
		reason = "Did not meet community or licensing guidelines"
	}

	var ownerID, title string
	if err := h.db.QueryRowContext(r.Context(), `SELECT COALESCE(owner_user_id, ''), COALESCE(title, '') FROM assets WHERE id = ?`, id).Scan(&ownerID, &title); err != nil {
		writeError(w, http.StatusNotFound, "asset_not_found", "asset not found")
		return
	}
	_, _ = h.db.ExecContext(r.Context(), `UPDATE assets SET publication_status = 'rejected', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`, id)
	_, _ = h.db.ExecContext(r.Context(), `UPDATE native_photos SET rejection_reason = ? WHERE asset_id = ?`, reason, id)
	_ = uploads.SyncFTS(r.Context(), h.db, id, false)
	h.recordDecision(r, id, p.ID, "rejected", reason)
	if ownerID != "" {
		h.notify(r, ownerID, "moderation_rejected", "Photo rejected", "Your photo \""+title+"\" was rejected: "+reason, "/studio")
	}
	h.search.InvalidateCache(r.Context())
	writeJSON(w, http.StatusOK, map[string]any{"id": id, "publicationStatus": "rejected", "reason": reason})
}

func (h *Handler) HideAsset(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	id := chi.URLParam(r, "id")
	_, _ = h.db.ExecContext(r.Context(), `UPDATE assets SET publication_status = 'hidden' WHERE id = ?`, id)
	_, _ = h.db.ExecContext(r.Context(), `INSERT OR REPLACE INTO blocked_assets (asset_id, reason, blocked_by_user_id) VALUES (?, 'hidden by moderator', ?)`, id, p.ID)
	_ = uploads.SyncFTS(r.Context(), h.db, id, false)
	h.recordDecision(r, id, p.ID, "hidden", "hidden by moderator")
	h.search.InvalidateCache(r.Context())
	writeJSON(w, http.StatusOK, map[string]any{"id": id, "publicationStatus": "hidden"})
}

func (h *Handler) RestoreAsset(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	id := chi.URLParam(r, "id")
	_, _ = h.db.ExecContext(r.Context(), `DELETE FROM blocked_assets WHERE asset_id = ?`, id)
	_, _ = h.db.ExecContext(r.Context(), `UPDATE assets SET publication_status = 'published' WHERE id = ?`, id)
	_ = uploads.SyncFTS(r.Context(), h.db, id, true)
	h.recordDecision(r, id, p.ID, "restored", "")
	h.search.InvalidateCache(r.Context())
	writeJSON(w, http.StatusOK, map[string]any{"id": id, "publicationStatus": "published"})
}

func (h *Handler) recordDecision(r *http.Request, assetID, reviewerID, decision, reason string) {
	rid, _, _ := auth.NewRandomToken(12)
	_, _ = h.db.ExecContext(r.Context(), `
		INSERT INTO publication_reviews (id, asset_id, reviewer_user_id, decision, reason)
		VALUES (?, ?, ?, ?, ?)`, rid, assetID, reviewerID, decision, reason,
	)
}

func (h *Handler) notify(r *http.Request, userID, kind, title, body, link string) {
	nid, _, _ := auth.NewRandomToken(12)
	_, _ = h.db.ExecContext(r.Context(), `
		INSERT INTO notifications (id, user_id, kind, title, body, link_url)
		VALUES (?, ?, ?, ?, ?, ?)`, nid, userID, kind, title, body, link,
	)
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
