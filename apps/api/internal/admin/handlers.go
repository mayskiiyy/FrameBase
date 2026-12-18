package admin

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/mayskiiyy/framebase/apps/api/internal/auth"
	"github.com/mayskiiyy/framebase/apps/api/internal/security"
)

const globalQuotaBytes int64 = 2 * 1024 * 1024 * 1024

type Handler struct {
	db       *sql.DB
	sessions *auth.SessionManager
}

func NewHandler(db *sql.DB, sessions *auth.SessionManager) *Handler {
	return &Handler{
		db:       db,
		sessions: sessions,
	}
}

type UserSummary struct {
	ID              string  `json:"id"`
	Email           string  `json:"email"`
	Username        string  `json:"username"`
	DisplayName     string  `json:"displayName"`
	Role            string  `json:"role"`
	EmailVerified   bool    `json:"emailVerified"`
	EmailVerifiedAt *string `json:"emailVerifiedAt"`
	IsBlocked       bool    `json:"isBlocked"`
	ActiveSessions  int     `json:"activeSessions"`
	PhotoCount      int     `json:"photoCount"`
	StorageBytes    int64   `json:"storageBytes"`
	CollectionCount int     `json:"collectionCount"`
	CreatedAt       string  `json:"createdAt"`
	UpdatedAt       string  `json:"updatedAt"`
}

type SessionSummary struct {
	ID        string `json:"id"`
	UserAgent string `json:"userAgent"`
	ExpiresAt string `json:"expiresAt"`
	CreatedAt string `json:"createdAt"`
}

type AuditLogEntry struct {
	ID            string         `json:"id"`
	ActorUserID   *string        `json:"actorUserId"`
	ActorUsername string         `json:"actorUsername"`
	Action        string         `json:"action"`
	TargetType    string         `json:"targetType"`
	TargetID      string         `json:"targetId"`
	Details       map[string]any `json:"details"`
	CreatedAt     string         `json:"createdAt"`
}

func (h *Handler) Overview(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	var (
		totalUsers        int
		verifiedUsers     int
		blockedUsers      int
		rootCount         int
		adminCount        int
		moderatorCount    int
		pendingModeration int
		openReports       int
		publishedAssets   int
		totalAssets       int
		totalCollections  int
		activeSessions    int
		totalStorageBytes int64
	)

	_ = h.db.QueryRowContext(ctx, `
		SELECT
			COUNT(*),
			COALESCE(SUM(CASE WHEN email_verified_at IS NOT NULL AND TRIM(email_verified_at) != '' THEN 1 ELSE 0 END), 0),
			COALESCE(SUM(CASE WHEN is_blocked != 0 THEN 1 ELSE 0 END), 0),
			COALESCE(SUM(CASE WHEN role = 'root' THEN 1 ELSE 0 END), 0),
			COALESCE(SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END), 0),
			COALESCE(SUM(CASE WHEN role = 'moderator' THEN 1 ELSE 0 END), 0)
		FROM users`,
	).Scan(&totalUsers, &verifiedUsers, &blockedUsers, &rootCount, &adminCount, &moderatorCount)

	_ = h.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM assets WHERE provider = 'native' AND publication_status = 'pending_review'`).Scan(&pendingModeration)
	_ = h.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM reports WHERE status = 'open'`).Scan(&openReports)
	_ = h.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM assets WHERE provider = 'native' AND publication_status = 'published'`).Scan(&publishedAssets)
	_ = h.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM assets WHERE provider = 'native'`).Scan(&totalAssets)
	_ = h.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM collections`).Scan(&totalCollections)
	_ = h.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM sessions WHERE expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`).Scan(&activeSessions)
	_ = h.db.QueryRowContext(ctx, `SELECT COALESCE(SUM(bytes_used), 0) FROM storage_usage`).Scan(&totalStorageBytes)

	writeJSON(w, http.StatusOK, map[string]any{
		"totalUsers":        totalUsers,
		"verifiedUsers":     verifiedUsers,
		"blockedUsers":      blockedUsers,
		"rootCount":         rootCount,
		"adminCount":        adminCount,
		"moderatorCount":    moderatorCount,
		"pendingModeration": pendingModeration,
		"openReports":       openReports,
		"publishedAssets":   publishedAssets,
		"totalAssets":       totalAssets,
		"totalCollections":  totalCollections,
		"activeSessions":    activeSessions,
		"totalStorageBytes": totalStorageBytes,
		"globalQuotaBytes":  globalQuotaBytes,
	})
}

func (h *Handler) ListUsers(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	q := r.URL.Query()
	search := strings.ToLower(strings.TrimSpace(q.Get("q")))
	roleFilter := strings.TrimSpace(q.Get("role"))
	statusFilter := strings.TrimSpace(q.Get("status"))

	limit := 50
	if raw := q.Get("limit"); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 && parsed <= 100 {
			limit = parsed
		}
	}
	offset := 0
	if raw := q.Get("offset"); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed >= 0 {
			offset = parsed
		}
	}

	where := make([]string, 0, 3)
	args := make([]any, 0, 6)

	if search != "" {
		like := "%" + search + "%"
		where = append(where, "(LOWER(u.username) LIKE ? OR LOWER(u.email) LIKE ? OR LOWER(u.display_name) LIKE ?)")
		args = append(args, like, like, like)
	}
	if roleFilter != "" && roleFilter != "all" {
		if !auth.IsValidRole(roleFilter) {
			writeError(w, http.StatusBadRequest, "invalid_role", "unsupported role filter")
			return
		}
		where = append(where, "u.role = ?")
		args = append(args, roleFilter)
	}
	switch statusFilter {
	case "active":
		where = append(where, "u.is_blocked = 0")
	case "blocked":
		where = append(where, "u.is_blocked != 0")
	case "unverified":
		where = append(where, "(u.email_verified_at IS NULL OR TRIM(u.email_verified_at) = '')")
	case "verified":
		where = append(where, "(u.email_verified_at IS NOT NULL AND TRIM(u.email_verified_at) != '')")
	}

	whereClause := ""
	if len(where) > 0 {
		whereClause = "WHERE " + strings.Join(where, " AND ")
	}

	var total int
	if err := h.db.QueryRowContext(ctx, "SELECT COUNT(*) FROM users u "+whereClause, args...).Scan(&total); err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to count users")
		return
	}

	queryArgs := append(append([]any{}, args...), limit, offset)
	rows, err := h.db.QueryContext(ctx, `
		SELECT
			u.id,
			u.email,
			u.username,
			u.display_name,
			u.role,
			u.email_verified_at,
			u.is_blocked,
			(SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
			COALESCE(su.photo_count, 0),
			COALESCE(su.bytes_used, 0),
			(SELECT COUNT(*) FROM collections c WHERE c.owner_user_id = u.id),
			u.created_at,
			u.updated_at
		FROM users u
		LEFT JOIN storage_usage su ON su.user_id = u.id
		`+whereClause+`
		ORDER BY
			CASE u.role
				WHEN 'root' THEN 0
				WHEN 'admin' THEN 1
				WHEN 'moderator' THEN 2
				ELSE 3
			END,
			u.created_at DESC
		LIMIT ? OFFSET ?`, queryArgs...,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to list users")
		return
	}
	defer func() { _ = rows.Close() }()

	items := make([]UserSummary, 0)
	for rows.Next() {
		u, scanErr := scanUserSummary(rows)
		if scanErr == nil {
			items = append(items, u)
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"items":  items,
		"total":  total,
		"limit":  limit,
		"offset": offset,
	})
}

func (h *Handler) GetUser(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	id := chi.URLParam(r, "id")

	user, err := h.loadUserSummary(ctx, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			writeError(w, http.StatusNotFound, "user_not_found", "user not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "db_error", "failed to load user")
		return
	}

	var bio, location, website string
	_ = h.db.QueryRowContext(ctx, `
		SELECT COALESCE(bio, ''), COALESCE(location, ''), COALESCE(website, '')
		FROM author_profiles WHERE user_id = ?`, id,
	).Scan(&bio, &location, &website)

	sessions := make([]SessionSummary, 0)
	if rows, sErr := h.db.QueryContext(ctx, `
		SELECT id, COALESCE(user_agent, ''), expires_at, created_at
		FROM sessions
		WHERE user_id = ? AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
		ORDER BY created_at DESC`, id,
	); sErr == nil {
		defer func() { _ = rows.Close() }()
		for rows.Next() {
			var s SessionSummary
			if rows.Scan(&s.ID, &s.UserAgent, &s.ExpiresAt, &s.CreatedAt) == nil {
				sessions = append(sessions, s)
			}
		}
	}

	logs := h.queryAuditLogs(ctx, id, 25)

	writeJSON(w, http.StatusOK, map[string]any{
		"user":     user,
		"profile":  map[string]string{"bio": bio, "location": location, "website": website},
		"sessions": sessions,
		"audit":    logs,
	})
}

type updateUserRequest struct {
	DisplayName   *string `json:"displayName"`
	Role          *string `json:"role"`
	IsBlocked     *bool   `json:"isBlocked"`
	EmailVerified *bool   `json:"emailVerified"`
}

func (h *Handler) UpdateUser(w http.ResponseWriter, r *http.Request) {
	actor, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	id := chi.URLParam(r, "id")
	var req updateUserRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16*1024)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid request body")
		return
	}

	ctx := r.Context()
	target, err := h.loadUserSummary(ctx, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			writeError(w, http.StatusNotFound, "user_not_found", "user not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "db_error", "failed to load user")
		return
	}

	isSelf := actor.ID == target.ID

	if !isSelf && !canManageTarget(actor.Role, target.Role) {
		writeError(w, http.StatusForbidden, "insufficient_role", "insufficient permissions to manage this account")
		return
	}

	changes := make(map[string]any)
	revokeSessions := false

	if req.DisplayName != nil {
		name := security.SanitizePlainText(*req.DisplayName, 80)
		if name == "" {
			writeError(w, http.StatusBadRequest, "invalid_display_name", "display name cannot be empty")
			return
		}
		if name != target.DisplayName {
			if _, err := h.db.ExecContext(ctx, `UPDATE users SET display_name = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`, name, target.ID); err != nil {
				writeError(w, http.StatusInternalServerError, "db_error", "failed to update display name")
				return
			}
			changes["displayName"] = map[string]string{"from": target.DisplayName, "to": name}
		}
	}

	if req.Role != nil {
		nextRole := strings.ToLower(strings.TrimSpace(*req.Role))
		if !auth.IsValidRole(nextRole) {
			writeError(w, http.StatusBadRequest, "invalid_role", "invalid role")
			return
		}
		if nextRole != target.Role {
			if isSelf {
				writeError(w, http.StatusBadRequest, "cannot_modify_self", "cannot change your own role")
				return
			}
			if !canAssignRole(actor.Role, nextRole) {
				writeError(w, http.StatusForbidden, "insufficient_role", "only root can assign admin or root roles")
				return
			}
			if target.Role == auth.RoleRoot && nextRole != auth.RoleRoot && h.countActiveRoots(ctx, target.ID) == 0 {
				writeError(w, http.StatusConflict, "last_root", "cannot demote the last active root account")
				return
			}
			if _, err := h.db.ExecContext(ctx, `UPDATE users SET role = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`, nextRole, target.ID); err != nil {
				writeError(w, http.StatusInternalServerError, "db_error", "failed to update role")
				return
			}
			if auth.RoleRank(nextRole) < auth.RoleRank(target.Role) {
				revokeSessions = true
			}
			changes["role"] = map[string]string{"from": target.Role, "to": nextRole}
		}
	}

	if req.IsBlocked != nil && *req.IsBlocked != target.IsBlocked {
		if isSelf {
			writeError(w, http.StatusBadRequest, "cannot_modify_self", "cannot block your own account")
			return
		}
		if *req.IsBlocked && target.Role == auth.RoleRoot && h.countActiveRoots(ctx, target.ID) == 0 {
			writeError(w, http.StatusConflict, "last_root", "cannot block the last active root account")
			return
		}
		blockedInt := 0
		if *req.IsBlocked {
			blockedInt = 1
			revokeSessions = true
		}
		if _, err := h.db.ExecContext(ctx, `UPDATE users SET is_blocked = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`, blockedInt, target.ID); err != nil {
			writeError(w, http.StatusInternalServerError, "db_error", "failed to update block status")
			return
		}
		changes["isBlocked"] = map[string]bool{"from": target.IsBlocked, "to": *req.IsBlocked}
	}

	if req.EmailVerified != nil && *req.EmailVerified != target.EmailVerified {
		if *req.EmailVerified {
			if _, err := h.db.ExecContext(ctx, `UPDATE users SET email_verified_at = COALESCE(email_verified_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`, target.ID); err != nil {
				writeError(w, http.StatusInternalServerError, "db_error", "failed to verify email")
				return
			}
		} else {
			if _, err := h.db.ExecContext(ctx, `UPDATE users SET email_verified_at = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`, target.ID); err != nil {
				writeError(w, http.StatusInternalServerError, "db_error", "failed to unverify email")
				return
			}
		}
		changes["emailVerified"] = map[string]bool{"from": target.EmailVerified, "to": *req.EmailVerified}
	}

	if revokeSessions {
		_ = h.sessions.RevokeAllSessions(ctx, target.ID)
		changes["sessionsRevoked"] = true
	}

	if len(changes) > 0 {
		h.recordAudit(ctx, actor.ID, "admin.user.update", "user", target.ID, map[string]any{
			"username": target.Username,
			"changes":  changes,
		})
	}

	updated, err := h.loadUserSummary(ctx, target.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to reload user")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"user": updated})
}

func (h *Handler) RevokeUserSessions(w http.ResponseWriter, r *http.Request) {
	actor, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	id := chi.URLParam(r, "id")
	ctx := r.Context()

	target, err := h.loadUserSummary(ctx, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			writeError(w, http.StatusNotFound, "user_not_found", "user not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "db_error", "failed to load user")
		return
	}
	if actor.ID != target.ID && !canManageTarget(actor.Role, target.Role) {
		writeError(w, http.StatusForbidden, "insufficient_role", "insufficient permissions to revoke sessions")
		return
	}
	if err := h.sessions.RevokeAllSessions(ctx, target.ID); err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to revoke sessions")
		return
	}
	h.recordAudit(ctx, actor.ID, "admin.user.revoke_sessions", "user", target.ID, map[string]any{
		"username": target.Username,
	})
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "userId": target.ID})
}

type resetPasswordRequest struct {
	NewPassword string `json:"newPassword"`
}

func (h *Handler) ResetUserPassword(w http.ResponseWriter, r *http.Request) {
	actor, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	id := chi.URLParam(r, "id")
	var req resetPasswordRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8*1024)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid request body")
		return
	}

	ctx := r.Context()
	target, err := h.loadUserSummary(ctx, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			writeError(w, http.StatusNotFound, "user_not_found", "user not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "db_error", "failed to load user")
		return
	}
	if actor.ID != target.ID && !canManageTarget(actor.Role, target.Role) {
		writeError(w, http.StatusForbidden, "insufficient_role", "insufficient permissions to reset this password")
		return
	}
	hash, err := auth.HashPassword(req.NewPassword)
	if err != nil {
		writeError(w, http.StatusBadRequest, "weak_password", err.Error())
		return
	}
	if _, err := h.db.ExecContext(ctx, `UPDATE users SET password_hash = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`, hash, target.ID); err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to update password")
		return
	}
	_ = h.sessions.RevokeAllSessions(ctx, target.ID)
	h.recordAudit(ctx, actor.ID, "admin.user.reset_password", "user", target.ID, map[string]any{
		"username": target.Username,
	})
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "userId": target.ID})
}

func (h *Handler) DeleteUser(w http.ResponseWriter, r *http.Request) {
	actor, ok := auth.PrincipalFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	id := chi.URLParam(r, "id")
	ctx := r.Context()

	target, err := h.loadUserSummary(ctx, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			writeError(w, http.StatusNotFound, "user_not_found", "user not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "db_error", "failed to load user")
		return
	}
	if actor.ID == target.ID {
		writeError(w, http.StatusBadRequest, "cannot_modify_self", "cannot delete your own account from admin console")
		return
	}
	if !canManageTarget(actor.Role, target.Role) {
		writeError(w, http.StatusForbidden, "insufficient_role", "insufficient permissions to delete this account")
		return
	}
	if target.Role == auth.RoleRoot && h.countActiveRoots(ctx, target.ID) == 0 {
		writeError(w, http.StatusConflict, "last_root", "cannot delete the last active root account")
		return
	}
	if _, err := h.db.ExecContext(ctx, `DELETE FROM users WHERE id = ?`, target.ID); err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to delete user")
		return
	}
	h.recordAudit(ctx, actor.ID, "admin.user.delete", "user", target.ID, map[string]any{
		"username": target.Username,
		"email":    target.Email,
		"role":     target.Role,
	})
	writeJSON(w, http.StatusOK, map[string]any{"deleted": true, "id": target.ID})
}

func (h *Handler) ListAuditLogs(w http.ResponseWriter, r *http.Request) {
	limit := 100
	if raw := r.URL.Query().Get("limit"); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 && parsed <= 200 {
			limit = parsed
		}
	}
	targetID := strings.TrimSpace(r.URL.Query().Get("targetId"))
	items := h.queryAuditLogs(r.Context(), targetID, limit)
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *Handler) loadUserSummary(ctx context.Context, id string) (UserSummary, error) {
	row := h.db.QueryRowContext(ctx, `
		SELECT
			u.id,
			u.email,
			u.username,
			u.display_name,
			u.role,
			u.email_verified_at,
			u.is_blocked,
			(SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
			COALESCE(su.photo_count, 0),
			COALESCE(su.bytes_used, 0),
			(SELECT COUNT(*) FROM collections c WHERE c.owner_user_id = u.id),
			u.created_at,
			u.updated_at
		FROM users u
		LEFT JOIN storage_usage su ON su.user_id = u.id
		WHERE u.id = ?
		LIMIT 1`, id,
	)
	return scanUserSummary(row)
}

type rowScanner interface {
	Scan(dest ...any) error
}

func scanUserSummary(s rowScanner) (UserSummary, error) {
	var (
		u          UserSummary
		verifiedAt sql.NullString
		isBlocked  int
	)
	err := s.Scan(
		&u.ID,
		&u.Email,
		&u.Username,
		&u.DisplayName,
		&u.Role,
		&verifiedAt,
		&isBlocked,
		&u.ActiveSessions,
		&u.PhotoCount,
		&u.StorageBytes,
		&u.CollectionCount,
		&u.CreatedAt,
		&u.UpdatedAt,
	)
	if err != nil {
		return UserSummary{}, err
	}
	if verifiedAt.Valid && strings.TrimSpace(verifiedAt.String) != "" {
		v := verifiedAt.String
		u.EmailVerifiedAt = &v
		u.EmailVerified = true
	}
	u.IsBlocked = isBlocked != 0
	return u, nil
}

func (h *Handler) countActiveRoots(ctx context.Context, excludeID string) int {
	var count int
	_ = h.db.QueryRowContext(ctx, `
		SELECT COUNT(*) FROM users
		WHERE role = 'root' AND is_blocked = 0 AND id != ?`, excludeID,
	).Scan(&count)
	return count
}

func (h *Handler) queryAuditLogs(ctx context.Context, targetID string, limit int) []AuditLogEntry {
	query := `
		SELECT al.id, al.actor_user_id, COALESCE(u.username, 'system'), al.action, al.target_type, al.target_id, COALESCE(al.details_json, '{}'), al.created_at
		FROM audit_logs al
		LEFT JOIN users u ON u.id = al.actor_user_id`
	args := make([]any, 0, 2)
	if targetID != "" {
		query += ` WHERE al.target_id = ?`
		args = append(args, targetID)
	}
	query += ` ORDER BY al.created_at DESC LIMIT ?`
	args = append(args, limit)

	rows, err := h.db.QueryContext(ctx, query, args...)
	if err != nil {
		return []AuditLogEntry{}
	}
	defer func() { _ = rows.Close() }()

	items := make([]AuditLogEntry, 0)
	for rows.Next() {
		var (
			entry      AuditLogEntry
			actorID    sql.NullString
			detailsRaw string
		)
		if rows.Scan(&entry.ID, &actorID, &entry.ActorUsername, &entry.Action, &entry.TargetType, &entry.TargetID, &detailsRaw, &entry.CreatedAt) == nil {
			if actorID.Valid {
				v := actorID.String
				entry.ActorUserID = &v
			}
			var parsed map[string]any
			if json.Unmarshal([]byte(detailsRaw), &parsed) == nil && parsed != nil {
				entry.Details = parsed
			} else {
				entry.Details = map[string]any{}
			}
			items = append(items, entry)
		}
	}
	return items
}

func (h *Handler) recordAudit(ctx context.Context, actorID, action, targetType, targetID string, details map[string]any) {
	id, _, _ := auth.NewRandomToken(12)
	raw, _ := json.Marshal(details)
	_, _ = h.db.ExecContext(ctx, `
		INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id, details_json)
		VALUES (?, ?, ?, ?, ?, ?)`,
		id, actorID, action, targetType, targetID, string(raw),
	)
}

func canManageTarget(actorRole, targetRole string) bool {
	if auth.IsRoot(actorRole) {
		return true
	}
	if actorRole == auth.RoleAdmin {
		return targetRole == auth.RoleUser || targetRole == auth.RoleModerator
	}
	return false
}

func canAssignRole(actorRole, nextRole string) bool {
	if auth.IsRoot(actorRole) {
		return auth.IsValidRole(nextRole)
	}
	if actorRole == auth.RoleAdmin {
		return nextRole == auth.RoleUser || nextRole == auth.RoleModerator
	}
	return false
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
