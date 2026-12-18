package uploads

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"path/filepath"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/mayskiiyy/framebase/apps/api/internal/auth"
	"github.com/mayskiiyy/framebase/apps/api/internal/licensing"
	"github.com/mayskiiyy/framebase/apps/api/internal/media/processor"
	"github.com/mayskiiyy/framebase/apps/api/internal/media/storage"
	"github.com/mayskiiyy/framebase/apps/api/internal/search"
	"github.com/mayskiiyy/framebase/apps/api/internal/security"
)

const (
	UserQuotaBytes   int64 = 250 * 1024 * 1024
	GlobalQuotaBytes int64 = 2 * 1024 * 1024 * 1024
)

var allowedUserLicenses = map[string]bool{
	"all-rights-reserved": true,
	"cc0":                 true,
	"cc-by":               true,
	"cc-by-sa":            true,
	"cc-by-nc":            true,
	"cc-by-nc-sa":         true,
	"cc-by-nd":            true,
	"cc-by-nc-nd":         true,
}

type Handler struct {
	db        *sql.DB
	store     storage.Adapter
	processor *processor.Service
	search    *search.Service
	limiter   *security.RateLimiter
}

func NewHandler(db *sql.DB, store storage.Adapter, proc *processor.Service, searchSvc *search.Service, limiter *security.RateLimiter) *Handler {
	return &Handler{
		db:        db,
		store:     store,
		processor: proc,
		search:    searchSvc,
		limiter:   limiter,
	}
}

func (h *Handler) UploadFile(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	if !h.limiter.Allow("upload:"+p.ID, 10, time.Hour) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "upload limit exceeded (10 per hour)")
		return
	}

	userUsed, globalUsed, err := h.currentUsage(r, p.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to verify storage quota")
		return
	}
	if userUsed >= UserQuotaBytes {
		writeError(w, http.StatusInsufficientStorage, "user_quota_exceeded", "user storage quota (250 MB) exceeded")
		return
	}
	if globalUsed >= GlobalQuotaBytes {
		writeError(w, http.StatusInsufficientStorage, "global_quota_exceeded", "platform media storage quota (2 GB) reached")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, processor.MaxUploadBytes+64*1024)
	if err := r.ParseMultipartForm(processor.MaxUploadBytes); err != nil {
		writeError(w, http.StatusRequestEntityTooLarge, "file_too_large", "upload exceeds 20 MB limit")
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		writeError(w, http.StatusBadRequest, "missing_file", "multipart field 'file' is required")
		return
	}
	defer func() { _ = file.Close() }()

	uploadID, _, err := auth.NewRandomToken(16)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "failed to allocate upload id")
		return
	}
	quarantineKey := fmt.Sprintf("quarantine/%s.bin", uploadID)
	rawSize, err := processor.CopyQuarantineStream(h.store, quarantineKey, file, processor.MaxUploadBytes)
	if err != nil {
		writeError(w, http.StatusBadRequest, "quarantine_failed", err.Error())
		return
	}
	defer func() { _ = h.store.Delete(quarantineKey) }()

	processed, err := h.processor.ProcessQuarantined(r.Context(), quarantineKey, uploadID)
	if err != nil {
		status := http.StatusBadRequest
		if errors.Is(err, processor.ErrFileTooLarge) {
			status = http.StatusRequestEntityTooLarge
		}
		writeError(w, status, "processing_failed", err.Error())
		return
	}

	var totalVariantBytes int64
	seenKeys := make(map[string]struct{})
	for _, v := range processed.Variants {
		if _, seen := seenKeys[v.StorageKey]; !seen {
			seenKeys[v.StorageKey] = struct{}{}
			totalVariantBytes += v.ByteSize
		}
	}

	if userUsed+totalVariantBytes > UserQuotaBytes || globalUsed+totalVariantBytes > GlobalQuotaBytes {
		for k := range seenKeys {
			_ = h.store.Delete(k)
		}
		writeError(w, http.StatusInsufficientStorage, "quota_exceeded", "processed media would exceed storage quota")
		return
	}

	paletteJSON, _ := json.Marshal(processed.Palette)
	variantsJSON, _ := json.Marshal(processed.Variants)
	origName := security.SanitizePlainText(filepath.Base(header.Filename), 120)

	tx, err := h.db.BeginTx(r.Context(), nil)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to save upload")
		return
	}
	defer func() { _ = tx.Rollback() }()

	_, err = tx.ExecContext(r.Context(), `
		INSERT INTO upload_sessions (id, user_id, status, original_filename, mime_type, byte_size, width, height, sha256, palette_json, variants_json)
		VALUES (?, ?, 'ready', ?, ?, ?, ?, ?, ?, ?, ?)`,
		uploadID, p.ID, origName, processed.MimeType, totalVariantBytes, processed.Width, processed.Height, processed.SHA256, string(paletteJSON), string(variantsJSON),
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to record upload session")
		return
	}

	seenKeys = make(map[string]struct{})
	for _, v := range processed.Variants {
		if _, seen := seenKeys[v.StorageKey]; seen {
			continue
		}
		seenKeys[v.StorageKey] = struct{}{}
		objID, _, _ := auth.NewRandomToken(12)
		_, err = tx.ExecContext(r.Context(), `
			INSERT INTO media_objects (id, asset_id, owner_user_id, variant, storage_key, mime_type, byte_size, sha256)
			VALUES (?, NULL, ?, ?, ?, ?, ?, ?)`,
			objID, p.ID, v.Label, v.StorageKey, v.MimeType, v.ByteSize, v.SHA256,
		)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "db_error", "failed to record media objects")
			return
		}
	}

	_, _ = tx.ExecContext(r.Context(), `
		INSERT INTO storage_usage (user_id, bytes_used, photo_count)
		VALUES (?, ?, 0)
		ON CONFLICT(user_id) DO UPDATE SET bytes_used = bytes_used + excluded.bytes_used, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
		p.ID, totalVariantBytes,
	)

	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to commit upload")
		return
	}

	writeJSON(w, http.StatusCreated, map[string]any{
		"uploadId":      uploadID,
		"status":        "ready",
		"rawBytes":      rawSize,
		"storedBytes":   totalVariantBytes,
		"width":         processed.Width,
		"height":        processed.Height,
		"format":        processed.Format,
		"mimeType":      processed.MimeType,
		"sha256":        processed.SHA256,
		"palette":       processed.Palette,
		"variants":      processed.Variants,
		"userQuotaUsed": userUsed + totalVariantBytes,
		"userQuotaMax":  UserQuotaBytes,
	})
}

func (h *Handler) GetUpload(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	id := chi.URLParam(r, "id")
	var status, mime, paletteJSON, variantsJSON string
	var width, height int
	var byteSize int64
	err := h.db.QueryRowContext(r.Context(), `
		SELECT status, mime_type, byte_size, width, height, palette_json, variants_json
		FROM upload_sessions WHERE id = ? AND user_id = ?`, id, p.ID,
	).Scan(&status, &mime, &byteSize, &width, &height, &paletteJSON, &variantsJSON)
	if err != nil {
		writeError(w, http.StatusNotFound, "upload_not_found", "upload session not found")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"uploadId": id,
		"status":   status,
		"mimeType": mime,
		"byteSize": byteSize,
		"width":    width,
		"height":   height,
		"palette":  json.RawMessage(paletteJSON),
		"variants": json.RawMessage(variantsJSON),
	})
}

func (h *Handler) DeleteUpload(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	id := chi.URLParam(r, "id")
	var variantsJSON string
	var byteSize int64
	err := h.db.QueryRowContext(r.Context(), `SELECT variants_json, byte_size FROM upload_sessions WHERE id = ? AND user_id = ?`, id, p.ID).Scan(&variantsJSON, &byteSize)
	if err != nil {
		writeError(w, http.StatusNotFound, "upload_not_found", "upload not found")
		return
	}
	var variants []processor.GeneratedVariant
	_ = json.Unmarshal([]byte(variantsJSON), &variants)
	for _, v := range variants {
		_ = h.store.Delete(v.StorageKey)
		_, _ = h.db.ExecContext(r.Context(), `DELETE FROM media_objects WHERE storage_key = ? AND owner_user_id = ? AND asset_id IS NULL`, v.StorageKey, p.ID)
	}
	_, _ = h.db.ExecContext(r.Context(), `DELETE FROM upload_sessions WHERE id = ? AND user_id = ?`, id, p.ID)
	_, _ = h.db.ExecContext(r.Context(), `UPDATE storage_usage SET bytes_used = MAX(0, bytes_used - ?) WHERE user_id = ?`, byteSize, p.ID)
	writeJSON(w, http.StatusOK, map[string]any{"deleted": true})
}

type createPhotoRequest struct {
	UploadID        string   `json:"uploadId"`
	Title           string   `json:"title"`
	AltText         string   `json:"altText"`
	Description     string   `json:"description"`
	Tags            []string `json:"tags"`
	LicenseCode     string   `json:"licenseCode"`
	CameraModel     string   `json:"cameraModel"`
	LensModel       string   `json:"lensModel"`
	LocationGeneral string   `json:"locationGeneral"`
	RightsConfirmed bool     `json:"rightsConfirmed"`
	Submit          bool     `json:"submit"`
}

func (h *Handler) CreatePhoto(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	var req createPhotoRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64*1024)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid request body")
		return
	}
	if !req.RightsConfirmed {
		writeError(w, http.StatusBadRequest, "rights_required", "rights confirmation is mandatory")
		return
	}
	title := security.SanitizePlainText(req.Title, 120)
	altText := security.SanitizePlainText(req.AltText, 240)
	if title == "" || altText == "" {
		writeError(w, http.StatusBadRequest, "validation_error", "title and altText are required")
		return
	}
	licCode := strings.ToLower(strings.TrimSpace(req.LicenseCode))
	if !allowedUserLicenses[licCode] {
		writeError(w, http.StatusBadRequest, "invalid_license", "unsupported user license")
		return
	}

	var mimeType, sha, paletteJSON, variantsJSON string
	var byteSize int64
	var width, height int
	err := h.db.QueryRowContext(r.Context(), `
		SELECT mime_type, byte_size, width, height, sha256, palette_json, variants_json
		FROM upload_sessions WHERE id = ? AND user_id = ? AND status = 'ready'`,
		req.UploadID, p.ID,
	).Scan(&mimeType, &byteSize, &width, &height, &sha, &paletteJSON, &variantsJSON)
	if err != nil {
		writeError(w, http.StatusNotFound, "upload_not_found", "ready upload session not found")
		return
	}

	var variants []processor.GeneratedVariant
	_ = json.Unmarshal([]byte(variantsJSON), &variants)
	thumbURL, previewURL, origURL := "", "", ""
	for _, v := range variants {
		switch v.Label {
		case "thumb":
			thumbURL = v.URL
		case "medium", "small":
			if previewURL == "" || v.Label == "medium" {
				previewURL = v.URL
			}
		case "full":
			origURL = v.URL
		}
	}
	if thumbURL == "" {
		thumbURL = origURL
	}
	if previewURL == "" {
		previewURL = origURL
	}

	assetID := "native:" + req.UploadID
	status := "draft"
	if req.Submit {
		status = "pending_review"
	}
	aspect := float64(width) / float64(max(1, height))
	format := strings.TrimPrefix(mimeType, "image/")
	lic := licensing.Resolve(licCode, "4.0", "")
	licURL := ""
	if lic.URL != nil {
		licURL = *lic.URL
	}
	cleanTags := cleanTagList(req.Tags)
	tagsText := strings.Join(cleanTags, ", ")
	desc := security.SanitizePlainText(req.Description, 3000)

	tx, err := h.db.BeginTx(r.Context(), nil)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to create photo")
		return
	}
	defer func() { _ = tx.Rollback() }()

	_, err = tx.ExecContext(r.Context(), `
		INSERT INTO assets (
			id, provider, external_id, original_source, owner_user_id, title, description, alt_text,
			thumbnail_url, preview_url, original_url, source_page_url, width, height, aspect_ratio,
			format, mime_type, file_size, author_id, license_code, license_url, source_hash,
			maturity, publication_status
		) VALUES (?, 'native', ?, 'framebase', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'safe', ?)`,
		assetID, req.UploadID, p.ID, title, desc, altText,
		thumbURL, previewURL, origURL, "/image/"+assetID, width, height, aspect,
		format, mimeType, byteSize, p.Username, lic.Code, licURL, sha, status,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to insert asset")
		return
	}

	_, err = tx.ExecContext(r.Context(), `
		INSERT INTO native_photos (asset_id, tags_text, camera_model, lens_model, location_general, palette_json)
		VALUES (?, ?, ?, ?, ?, ?)`,
		assetID, tagsText,
		security.SanitizePlainText(req.CameraModel, 80),
		security.SanitizePlainText(req.LensModel, 80),
		security.SanitizePlainText(req.LocationGeneral, 100),
		paletteJSON,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to insert photo details")
		return
	}

	histID, _, _ := auth.NewRandomToken(12)
	_, _ = tx.ExecContext(r.Context(), `
		INSERT INTO asset_license_history (id, asset_id, previous_license, new_license, changed_by_user_id)
		VALUES (?, ?, '', ?, ?)`, histID, assetID, lic.Code, p.ID,
	)

	for _, v := range variants {
		_, _ = tx.ExecContext(r.Context(), `UPDATE media_objects SET asset_id = ? WHERE storage_key = ? AND owner_user_id = ?`, assetID, v.StorageKey, p.ID)
	}
	_, _ = tx.ExecContext(r.Context(), `UPDATE upload_sessions SET status = 'committed' WHERE id = ?`, req.UploadID)
	_, _ = tx.ExecContext(r.Context(), `UPDATE storage_usage SET photo_count = photo_count + 1 WHERE user_id = ?`, p.ID)

	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to commit photo")
		return
	}

	writeJSON(w, http.StatusCreated, map[string]any{
		"id":                assetID,
		"publicationStatus": status,
		"title":             title,
		"licenseCode":       lic.Code,
		"thumbnailUrl":      thumbURL,
	})
}

type updatePhotoRequest struct {
	Title       *string  `json:"title"`
	Description *string  `json:"description"`
	AltText     *string  `json:"altText"`
	Tags        []string `json:"tags"`
	LicenseCode *string  `json:"licenseCode"`
}

func (h *Handler) UpdatePhoto(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	id := chi.URLParam(r, "id")
	var currentStatus, currentLic string
	err := h.db.QueryRowContext(r.Context(), `SELECT publication_status, license_code FROM assets WHERE id = ? AND owner_user_id = ?`, id, p.ID).Scan(&currentStatus, &currentLic)
	if err != nil {
		writeError(w, http.StatusNotFound, "photo_not_found", "photo not found")
		return
	}

	var req updatePhotoRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 32*1024)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid request body")
		return
	}

	if req.Title != nil {
		if t := security.SanitizePlainText(*req.Title, 120); t != "" {
			_, _ = h.db.ExecContext(r.Context(), `UPDATE assets SET title = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`, t, id)
		}
	}
	if req.Description != nil {
		d := security.SanitizePlainText(*req.Description, 3000)
		_, _ = h.db.ExecContext(r.Context(), `UPDATE assets SET description = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`, d, id)
	}
	if req.AltText != nil {
		if a := security.SanitizePlainText(*req.AltText, 240); a != "" {
			_, _ = h.db.ExecContext(r.Context(), `UPDATE assets SET alt_text = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`, a, id)
		}
	}
	if req.Tags != nil {
		tagsText := strings.Join(cleanTagList(req.Tags), ", ")
		_, _ = h.db.ExecContext(r.Context(), `UPDATE native_photos SET tags_text = ? WHERE asset_id = ?`, tagsText, id)
	}
	if req.LicenseCode != nil {
		lc := strings.ToLower(strings.TrimSpace(*req.LicenseCode))
		if allowedUserLicenses[lc] && lc != currentLic {
			lic := licensing.Resolve(lc, "4.0", "")
			licURL := ""
			if lic.URL != nil {
				licURL = *lic.URL
			}
			_, _ = h.db.ExecContext(r.Context(), `UPDATE assets SET license_code = ?, license_url = ? WHERE id = ?`, lic.Code, licURL, id)
			histID, _, _ := auth.NewRandomToken(12)
			_, _ = h.db.ExecContext(r.Context(), `INSERT INTO asset_license_history (id, asset_id, previous_license, new_license, changed_by_user_id) VALUES (?, ?, ?, ?, ?)`, histID, id, currentLic, lic.Code, p.ID)
		}
	}
	if currentStatus == "published" {
		_ = SyncFTS(r.Context(), h.db, id, true)
		h.search.InvalidateCache(r.Context())
	}
	writeJSON(w, http.StatusOK, map[string]any{"updated": true, "id": id})
}

func (h *Handler) SubmitPhoto(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	id := chi.URLParam(r, "id")
	res, err := h.db.ExecContext(r.Context(), `
		UPDATE assets SET publication_status = 'pending_review', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
		WHERE id = ? AND owner_user_id = ? AND publication_status IN ('draft', 'rejected', 'hidden')`, id, p.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to submit photo")
		return
	}
	rows, _ := res.RowsAffected()
	if rows == 0 {
		writeError(w, http.StatusNotFound, "photo_not_found", "photo cannot be submitted")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"id": id, "publicationStatus": "pending_review"})
}

func (h *Handler) HidePhoto(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	id := chi.URLParam(r, "id")
	res, err := h.db.ExecContext(r.Context(), `
		UPDATE assets SET publication_status = 'hidden', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
		WHERE id = ? AND owner_user_id = ?`, id, p.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to hide photo")
		return
	}
	rows, _ := res.RowsAffected()
	if rows == 0 {
		writeError(w, http.StatusNotFound, "photo_not_found", "photo not found")
		return
	}
	_ = SyncFTS(r.Context(), h.db, id, false)
	h.search.InvalidateCache(r.Context())
	writeJSON(w, http.StatusOK, map[string]any{"id": id, "publicationStatus": "hidden"})
}

func (h *Handler) DeletePhoto(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	id := chi.URLParam(r, "id")
	var exists int
	if err := h.db.QueryRowContext(r.Context(), `SELECT COUNT(*) FROM assets WHERE id = ? AND owner_user_id = ?`, id, p.ID).Scan(&exists); err != nil || exists == 0 {
		writeError(w, http.StatusNotFound, "photo_not_found", "photo not found")
		return
	}

	rows, err := h.db.QueryContext(r.Context(), `SELECT storage_key, byte_size FROM media_objects WHERE asset_id = ? AND owner_user_id = ?`, id, p.ID)
	var freed int64
	if err == nil {
		defer func() { _ = rows.Close() }()
		for rows.Next() {
			var key string
			var sz int64
			if rows.Scan(&key, &sz) == nil {
				_ = h.store.Delete(key)
				freed += sz
			}
		}
	}

	_ = SyncFTS(r.Context(), h.db, id, false)
	_, _ = h.db.ExecContext(r.Context(), `DELETE FROM assets WHERE id = ? AND owner_user_id = ?`, id, p.ID)
	_, _ = h.db.ExecContext(r.Context(), `UPDATE storage_usage SET bytes_used = MAX(0, bytes_used - ?), photo_count = MAX(0, photo_count - 1) WHERE user_id = ?`, freed, p.ID)
	h.search.InvalidateCache(r.Context())
	writeJSON(w, http.StatusOK, map[string]any{"deleted": true, "id": id})
}

func (h *Handler) ListMyPhotos(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	rows, err := h.db.QueryContext(r.Context(), `
		SELECT a.id, COALESCE(a.title, ''), COALESCE(a.description, ''), COALESCE(a.alt_text, ''),
		       a.thumbnail_url, a.preview_url, a.original_url, a.license_code, a.publication_status,
		       a.width, a.height, a.file_size, a.created_at,
		       COALESCE(np.tags_text, ''), COALESCE(np.rejection_reason, '')
		FROM assets a
		LEFT JOIN native_photos np ON np.asset_id = a.id
		WHERE a.provider = 'native' AND a.owner_user_id = ?
		ORDER BY a.created_at DESC`, p.ID,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to load photos")
		return
	}
	defer func() { _ = rows.Close() }()

	items := make([]map[string]any, 0)
	for rows.Next() {
		var id, title, desc, alt, thumb, prev, orig, lic, status, createdAt, tags, reason string
		var width, height, fileSize sql.NullInt64
		if rows.Scan(&id, &title, &desc, &alt, &thumb, &prev, &orig, &lic, &status, &width, &height, &fileSize, &createdAt, &tags, &reason) == nil {
			items = append(items, map[string]any{
				"id":                id,
				"title":             title,
				"description":       desc,
				"altText":           alt,
				"thumbnailUrl":      thumb,
				"previewUrl":        prev,
				"originalUrl":       orig,
				"licenseCode":       lic,
				"publicationStatus": status,
				"width":             width.Int64,
				"height":            height.Int64,
				"fileSize":          fileSize.Int64,
				"createdAt":         createdAt,
				"tags":              tags,
				"rejectionReason":   reason,
			})
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *Handler) GetStorage(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	userUsed, globalUsed, err := h.currentUsage(r, p.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to load storage usage")
		return
	}
	var photoCount int
	_ = h.db.QueryRowContext(r.Context(), `SELECT COALESCE(photo_count, 0) FROM storage_usage WHERE user_id = ?`, p.ID).Scan(&photoCount)
	writeJSON(w, http.StatusOK, map[string]any{
		"userBytesUsed":    userUsed,
		"userQuotaBytes":   UserQuotaBytes,
		"globalBytesUsed":  globalUsed,
		"globalQuotaBytes": GlobalQuotaBytes,
		"photoCount":       photoCount,
	})
}

func (h *Handler) ServeMedia(w http.ResponseWriter, r *http.Request) {
	bucket := chi.URLParam(r, "bucket")
	file := chi.URLParam(r, "file")
	if bucket != "originals" && bucket != "variants" && bucket != "avatars" {
		http.NotFound(w, r)
		return
	}
	key := bucket + "/" + file

	var (
		mimeType string
		ownerID  string
		status   sql.NullString
	)
	err := h.db.QueryRowContext(r.Context(), `
		SELECT mo.mime_type, mo.owner_user_id, a.publication_status
		FROM media_objects mo
		LEFT JOIN assets a ON a.id = mo.asset_id
		WHERE mo.storage_key = ?
		LIMIT 1`, key,
	).Scan(&mimeType, &ownerID, &status)
	if err != nil {
		http.NotFound(w, r)
		return
	}

	isPublished := status.Valid && status.String == "published"
	if !isPublished {
		p, ok := auth.PrincipalFromContext(r.Context())
		if !ok || (p.ID != ownerID && p.Role != "moderator" && p.Role != "admin") {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
	}

	f, err := h.store.Open(key)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer func() { _ = f.Close() }()

	w.Header().Set("Content-Type", mimeType)
	w.Header().Set("X-Content-Type-Options", "nosniff")
	if isPublished {
		w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	} else {
		w.Header().Set("Cache-Control", "private, no-cache")
	}
	if stat, statErr := f.Stat(); statErr == nil {
		http.ServeContent(w, r, file, stat.ModTime(), f)
		return
	}
	_, _ = io.Copy(w, f)
}

func SyncFTS(ctx context.Context, db *sql.DB, assetID string, include bool) error {
	if _, err := db.ExecContext(ctx, `DELETE FROM native_assets_fts WHERE asset_id = ?`, assetID); err != nil {
		return err
	}
	if !include {
		return nil
	}
	_, err := db.ExecContext(ctx, `
		INSERT INTO native_assets_fts (asset_id, title, description, tags_text)
		SELECT a.id, COALESCE(a.title, ''), COALESCE(a.description, ''), COALESCE(np.tags_text, '')
		FROM assets a
		LEFT JOIN native_photos np ON np.asset_id = a.id
		WHERE a.id = ? AND a.publication_status = 'published'`, assetID,
	)
	return err
}

func (h *Handler) currentUsage(r *http.Request, userID string) (int64, int64, error) {
	var userUsed, globalUsed int64
	_ = h.db.QueryRowContext(r.Context(), `SELECT COALESCE(bytes_used, 0) FROM storage_usage WHERE user_id = ?`, userID).Scan(&userUsed)
	if err := h.db.QueryRowContext(r.Context(), `SELECT COALESCE(SUM(bytes_used), 0) FROM storage_usage`).Scan(&globalUsed); err != nil {
		return 0, 0, err
	}
	return userUsed, globalUsed, nil
}

func cleanTagList(raw []string) []string {
	out := make([]string, 0, len(raw))
	seen := make(map[string]struct{})
	for _, t := range raw {
		c := strings.ToLower(security.SanitizePlainText(t, 40))
		if c == "" {
			continue
		}
		if _, ok := seen[c]; !ok {
			seen[c] = struct{}{}
			out = append(out, c)
		}
		if len(out) >= 20 {
			break
		}
	}
	return out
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
