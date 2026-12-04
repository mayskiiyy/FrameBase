package notifications

import (
	"database/sql"
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/mayskiiyy/framebase/apps/api/internal/auth"
)

type Handler struct {
	db *sql.DB
}

func NewHandler(db *sql.DB) *Handler {
	return &Handler{db: db}
}

func (h *Handler) List(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]any{"error": "unauthorized"})
		return
	}
	rows, err := h.db.QueryContext(r.Context(), `
		SELECT id, kind, title, body, link_url, is_read, created_at
		FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`, p.ID,
	)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "db_error"})
		return
	}
	defer func() { _ = rows.Close() }()

	items := make([]map[string]any, 0)
	unread := 0
	for rows.Next() {
		var id, kind, title, body, link, createdAt string
		var isRead int
		if rows.Scan(&id, &kind, &title, &body, &link, &isRead, &createdAt) == nil {
			if isRead == 0 {
				unread++
			}
			items = append(items, map[string]any{
				"id":        id,
				"kind":      kind,
				"title":     title,
				"body":      body,
				"linkUrl":   link,
				"read":      isRead == 1,
				"createdAt": createdAt,
			})
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"notifications": items, "unreadCount": unread})
}

func (h *Handler) MarkRead(w http.ResponseWriter, r *http.Request) {
	p, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]any{"error": "unauthorized"})
		return
	}
	id := chi.URLParam(r, "id")
	_, _ = h.db.ExecContext(r.Context(), `UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`, id, p.ID)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}
