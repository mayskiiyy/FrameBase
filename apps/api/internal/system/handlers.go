package system

import (
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/mayskiiyy/framebase/apps/api/internal/platform"
	"github.com/mayskiiyy/framebase/apps/api/internal/providers"
	"github.com/mayskiiyy/framebase/apps/api/internal/search"
)

type Handler struct {
	version  string
	db       *sql.DB
	valkey   *platform.ValkeyStore
	registry *providers.Registry
	search   *search.Service
}

func NewHandler(version string, db *sql.DB, valkey *platform.ValkeyStore, registry *providers.Registry, searchSvc *search.Service) *Handler {
	return &Handler{
		version:  version,
		db:       db,
		valkey:   valkey,
		registry: registry,
		search:   searchSvc,
	}
}

func (h *Handler) Live(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"status":    "ok",
		"version":   h.version,
		"timestamp": time.Now().UTC().Format(time.RFC3339),
	})
}

func (h *Handler) Ready(w http.ResponseWriter, r *http.Request) {
	checks := map[string]string{
		"sqlite": "ok",
		"valkey": "ok",
	}
	status := "ready"
	httpCode := http.StatusOK

	if err := platform.CheckSQLite(r.Context(), h.db); err != nil {
		checks["sqlite"] = "error"
		status = "unavailable"
		httpCode = http.StatusServiceUnavailable
	}

	if err := h.valkey.Ping(r.Context()); err != nil {
		checks["valkey"] = "degraded"
		if status == "ready" {
			status = "degraded"
		}
	}

	writeJSON(w, httpCode, map[string]any{
		"status":    status,
		"checks":    checks,
		"timestamp": time.Now().UTC().Format(time.RFC3339),
	})
}

func (h *Handler) ListProviders(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "public, max-age=120, stale-while-revalidate=300")
	writeJSON(w, http.StatusOK, map[string]any{
		"providers": h.registry.List(),
	})
}

func (h *Handler) Search(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	limit, _ := strconv.Atoi(q.Get("limit"))
	safeSearch := !strings.EqualFold(q.Get("safeSearch"), "false")

	var providerFilter []string
	if raw := strings.TrimSpace(q.Get("providers")); raw != "" {
		for _, p := range strings.Split(raw, ",") {
			if trimmed := strings.TrimSpace(p); trimmed != "" {
				providerFilter = append(providerFilter, trimmed)
			}
		}
	}

	req := providers.SearchRequest{
		Query:       q.Get("q"),
		Cursor:      q.Get("cursor"),
		Limit:       limit,
		MediaType:   q.Get("type"),
		Orientation: q.Get("orientation"),
		License:     q.Get("license"),
		Commercial:  q.Get("commercial"),
		Format:      q.Get("format"),
		Color:       q.Get("color"),
		Sort:        q.Get("sort"),
		SafeSearch:  safeSearch,
		Providers:   providerFilter,
	}

	resp, err := h.search.Search(r.Context(), req, middleware.GetReqID(r.Context()))
	if err != nil {
		writeError(w, http.StatusInternalServerError, "search_failed", "search execution failed")
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=120, stale-while-revalidate=300")
	writeJSON(w, http.StatusOK, resp)
}

func (h *Handler) Discover(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	limit, _ := strconv.Atoi(q.Get("limit"))
	req := providers.SearchRequest{
		Query:      "landscape",
		Cursor:     q.Get("cursor"),
		Limit:      limit,
		SafeSearch: true,
	}
	resp, err := h.search.Search(r.Context(), req, middleware.GetReqID(r.Context()))
	if err != nil {
		writeError(w, http.StatusInternalServerError, "discover_failed", "discover execution failed")
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=120, stale-while-revalidate=300")
	writeJSON(w, http.StatusOK, resp)
}

func (h *Handler) GetAsset(w http.ResponseWriter, r *http.Request) {
	id := unescapeParam(chi.URLParam(r, "id"))
	asset, err := h.search.GetAsset(r.Context(), id)
	if err != nil {
		if errors.Is(err, providers.ErrAssetNotFound) {
			writeError(w, http.StatusNotFound, "asset_not_found", "asset not found")
			return
		}
		writeError(w, http.StatusBadGateway, "upstream_error", "failed to fetch asset")
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=300, stale-while-revalidate=600")
	writeJSON(w, http.StatusOK, asset)
}

func (h *Handler) GetAssetAttribution(w http.ResponseWriter, r *http.Request) {
	id := unescapeParam(chi.URLParam(r, "id"))
	attr, err := h.search.GetAttribution(r.Context(), id)
	if err != nil {
		if errors.Is(err, providers.ErrAssetNotFound) {
			writeError(w, http.StatusNotFound, "asset_not_found", "asset not found")
			return
		}
		writeError(w, http.StatusBadGateway, "upstream_error", "failed to build attribution")
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=300, stale-while-revalidate=600")
	writeJSON(w, http.StatusOK, attr)
}

func (h *Handler) GetSimilarAssets(w http.ResponseWriter, r *http.Request) {
	id := unescapeParam(chi.URLParam(r, "id"))
	res, err := h.search.GetSimilar(r.Context(), id, middleware.GetReqID(r.Context()))
	if err != nil {
		if errors.Is(err, providers.ErrAssetNotFound) {
			writeError(w, http.StatusNotFound, "asset_not_found", "asset not found")
			return
		}
		writeError(w, http.StatusBadGateway, "upstream_error", "failed to load similar images")
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=300, stale-while-revalidate=600")
	writeJSON(w, http.StatusOK, res)
}

func unescapeParam(raw string) string {
	if val, err := url.PathUnescape(raw); err == nil {
		return val
	}
	return raw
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
