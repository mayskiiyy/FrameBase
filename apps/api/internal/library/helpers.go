package library

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"strings"

	"github.com/mayskiiyy/framebase/apps/api/internal/providers"
	"github.com/mayskiiyy/framebase/apps/api/internal/search"
	"github.com/mayskiiyy/framebase/apps/api/internal/security"
)

type Handler struct {
	db     *sql.DB
	search *search.Service
}

func NewHandler(db *sql.DB, searchSvc *search.Service) *Handler {
	return &Handler{
		db:     db,
		search: searchSvc,
	}
}

func newID(prefix string) string {
	b := make([]byte, 12)
	_, _ = rand.Read(b)
	return prefix + "_" + hex.EncodeToString(b)
}

func isSafeAssetURL(raw string) bool {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return false
	}
	if strings.HasPrefix(trimmed, "/api/v1/media/") {
		return true
	}
	u, err := url.Parse(trimmed)
	if err != nil {
		return false
	}
	return (u.Scheme == "https" || u.Scheme == "http") && u.Host != ""
}

func sanitizeAsset(asset *providers.ImageAsset) error {
	if asset == nil || strings.TrimSpace(asset.ID) == "" {
		return errors.New("asset id is required")
	}
	if !isSafeAssetURL(asset.ThumbnailURL) && !isSafeAssetURL(asset.PreviewURL) && !isSafeAssetURL(asset.OriginalURL) {
		return errors.New("asset must include at least one safe media URL")
	}
	if asset.ThumbnailURL != "" && !isSafeAssetURL(asset.ThumbnailURL) {
		return errors.New("invalid thumbnailUrl")
	}
	if asset.PreviewURL != "" && !isSafeAssetURL(asset.PreviewURL) {
		return errors.New("invalid previewUrl")
	}
	if asset.OriginalURL != "" && !isSafeAssetURL(asset.OriginalURL) {
		return errors.New("invalid originalUrl")
	}
	if asset.SourcePageURL != "" && !isSafeAssetURL(asset.SourcePageURL) {
		asset.SourcePageURL = ""
	}
	if asset.Title != nil {
		clean := security.SanitizePlainText(*asset.Title, 300)
		asset.Title = &clean
	}
	if asset.Description != nil {
		clean := security.SanitizePlainText(*asset.Description, 2000)
		asset.Description = &clean
	}
	if asset.AltText != nil {
		clean := security.SanitizePlainText(*asset.AltText, 500)
		asset.AltText = &clean
	}
	if asset.Tags == nil {
		asset.Tags = []string{}
	} else if len(asset.Tags) > 30 {
		asset.Tags = asset.Tags[:30]
	}
	if asset.CategoryIDs == nil {
		asset.CategoryIDs = []string{}
	}
	if asset.Variants == nil {
		asset.Variants = []providers.AssetVariant{}
	} else if len(asset.Variants) > 10 {
		asset.Variants = asset.Variants[:10]
	}
	return nil
}

func (h *Handler) resolveAndMarshalAsset(ctx context.Context, assetID string, supplied *providers.ImageAsset) (*providers.ImageAsset, string, error) {
	asset := supplied
	if asset == nil || strings.TrimSpace(asset.ID) == "" {
		if h.search == nil {
			return nil, "", errors.New("asset payload is required")
		}
		fetched, err := h.search.GetAsset(ctx, assetID)
		if err != nil {
			return nil, "", err
		}
		asset = fetched
	}
	if err := sanitizeAsset(asset); err != nil {
		return nil, "", err
	}
	encoded, err := json.Marshal(asset)
	if err != nil || len(encoded) > 64*1024 {
		return nil, "", errors.New("asset metadata invalid or too large")
	}
	return asset, string(encoded), nil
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
