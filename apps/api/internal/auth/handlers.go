package auth

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"net/mail"
	"regexp"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/mayskiiyy/framebase/apps/api/internal/security"
)

var usernameRegex = regexp.MustCompile(`^[a-z0-9_]{3,30}$`)

type Handler struct {
	db                  *sql.DB
	sessions            *SessionManager
	limiter             *security.RateLimiter
	registrationEnabled bool
}

func NewHandler(db *sql.DB, sessions *SessionManager, limiter *security.RateLimiter, registrationEnabled bool) *Handler {
	return &Handler{
		db:                  db,
		sessions:            sessions,
		limiter:             limiter,
		registrationEnabled: registrationEnabled,
	}
}

type registerRequest struct {
	Email       string `json:"email"`
	Username    string `json:"username"`
	DisplayName string `json:"displayName"`
	Password    string `json:"password"`
}

func (h *Handler) Register(w http.ResponseWriter, r *http.Request) {
	if !h.registrationEnabled {
		writeAuthError(w, http.StatusForbidden, "registration_disabled", "public registration is disabled")
		return
	}
	ipKey := "reg:" + security.ClientIP(r)
	if !h.limiter.Allow(ipKey, 3, time.Hour) {
		writeAuthError(w, http.StatusTooManyRequests, "rate_limited", "too many registration attempts")
		return
	}

	var req registerRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 32*1024)).Decode(&req); err != nil {
		writeAuthError(w, http.StatusBadRequest, "invalid_json", "invalid request body")
		return
	}

	email := strings.ToLower(strings.TrimSpace(req.Email))
	if _, err := mail.ParseAddress(email); err != nil {
		writeAuthError(w, http.StatusBadRequest, "invalid_email", "valid email is required")
		return
	}
	username := strings.ToLower(strings.TrimSpace(req.Username))
	if !usernameRegex.MatchString(username) {
		writeAuthError(w, http.StatusBadRequest, "invalid_username", "username must be 3-30 lowercase alphanumeric or underscore characters")
		return
	}
	displayName := security.SanitizePlainText(req.DisplayName, 80)
	if displayName == "" {
		displayName = username
	}
	hash, err := HashPassword(req.Password)
	if err != nil {
		writeAuthError(w, http.StatusBadRequest, "weak_password", err.Error())
		return
	}

	userID, _, err := NewRandomToken(16)
	if err != nil {
		writeAuthError(w, http.StatusInternalServerError, "internal_error", "failed to generate user id")
		return
	}

	tx, err := h.db.BeginTx(r.Context(), nil)
	if err != nil {
		writeAuthError(w, http.StatusInternalServerError, "db_error", "failed to start transaction")
		return
	}
	defer func() { _ = tx.Rollback() }()

	_, err = tx.ExecContext(r.Context(),
		`INSERT INTO users (id, email, username, display_name, password_hash, role) VALUES (?, ?, ?, ?, ?, 'user')`,
		userID, email, username, displayName, hash,
	)
	if err != nil {
		if strings.Contains(strings.ToLower(err.Error()), "unique") {
			writeAuthError(w, http.StatusConflict, "account_exists", "email or username already exists")
			return
		}
		writeAuthError(w, http.StatusInternalServerError, "db_error", "failed to create account")
		return
	}
	if _, err := tx.ExecContext(r.Context(), `INSERT INTO user_settings (user_id) VALUES (?)`, userID); err != nil {
		writeAuthError(w, http.StatusInternalServerError, "db_error", "failed to initialize settings")
		return
	}
	if _, err := tx.ExecContext(r.Context(), `INSERT INTO author_profiles (user_id) VALUES (?)`, userID); err != nil {
		writeAuthError(w, http.StatusInternalServerError, "db_error", "failed to initialize author profile")
		return
	}
	if err := tx.Commit(); err != nil {
		writeAuthError(w, http.StatusInternalServerError, "db_error", "failed to commit registration")
		return
	}

	_, rawToken, csrfToken, err := h.sessions.CreateSession(r.Context(), userID, r.UserAgent(), HashToken(security.ClientIP(r)))
	if err != nil {
		writeAuthError(w, http.StatusInternalServerError, "session_error", "account created but session failed")
		return
	}
	h.sessions.SetCookie(w, rawToken)
	writeAuthJSON(w, http.StatusCreated, map[string]any{
		"authenticated": true,
		"csrfToken":     csrfToken,
		"user": UserPrincipal{
			ID:          userID,
			Email:       email,
			Username:    username,
			DisplayName: displayName,
			Role:        "user",
		},
	})
}

type loginRequest struct {
	Identifier string `json:"identifier"`
	Password   string `json:"password"`
}

func (h *Handler) Login(w http.ResponseWriter, r *http.Request) {
	ipKey := "login:" + security.ClientIP(r)
	if !h.limiter.Allow(ipKey, 5, 15*time.Minute) {
		writeAuthError(w, http.StatusTooManyRequests, "rate_limited", "too many login attempts; try again later")
		return
	}

	var req loginRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16*1024)).Decode(&req); err != nil {
		writeAuthError(w, http.StatusBadRequest, "invalid_json", "invalid request body")
		return
	}
	identifier := strings.ToLower(strings.TrimSpace(req.Identifier))
	if identifier == "" || req.Password == "" {
		writeAuthError(w, http.StatusBadRequest, "missing_credentials", "identifier and password are required")
		return
	}

	var (
		p         UserPrincipal
		pwHash    string
		isBlocked int
	)
	err := h.db.QueryRowContext(r.Context(), `
		SELECT id, email, username, display_name, role, password_hash, is_blocked
		FROM users
		WHERE email = ? OR username = ?
		LIMIT 1`, identifier, identifier,
	).Scan(&p.ID, &p.Email, &p.Username, &p.DisplayName, &p.Role, &pwHash, &isBlocked)
	if err != nil {
		writeAuthError(w, http.StatusUnauthorized, "invalid_credentials", "invalid credentials")
		return
	}
	if isBlocked != 0 {
		writeAuthError(w, http.StatusForbidden, "account_blocked", "account is blocked")
		return
	}
	ok, err := VerifyPassword(req.Password, pwHash)
	if err != nil || !ok {
		writeAuthError(w, http.StatusUnauthorized, "invalid_credentials", "invalid credentials")
		return
	}

	_, rawToken, csrfToken, err := h.sessions.CreateSession(r.Context(), p.ID, r.UserAgent(), HashToken(security.ClientIP(r)))
	if err != nil {
		writeAuthError(w, http.StatusInternalServerError, "session_error", "failed to create session")
		return
	}
	h.sessions.SetCookie(w, rawToken)
	writeAuthJSON(w, http.StatusOK, map[string]any{
		"authenticated": true,
		"csrfToken":     csrfToken,
		"user":          p,
	})
}

func (h *Handler) Logout(w http.ResponseWriter, r *http.Request) {
	if p, ok := PrincipalFromContext(r.Context()); ok {
		_ = h.sessions.RevokeSession(r.Context(), p.SessionID, p.ID)
	}
	h.sessions.ClearCookie(w)
	writeAuthJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (h *Handler) LogoutAll(w http.ResponseWriter, r *http.Request) {
	p, ok := PrincipalFromContext(r.Context())
	if !ok {
		writeAuthError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	_ = h.sessions.RevokeAllSessions(r.Context(), p.ID)
	h.sessions.ClearCookie(w)
	writeAuthJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (h *Handler) Session(w http.ResponseWriter, r *http.Request) {
	p, ok := PrincipalFromContext(r.Context())
	if !ok {
		writeAuthJSON(w, http.StatusOK, map[string]any{
			"authenticated": false,
			"user":          nil,
		})
		return
	}
	writeAuthJSON(w, http.StatusOK, map[string]any{
		"authenticated": true,
		"csrfToken":     h.sessions.CSRFTokenForSession(p.SessionID),
		"user":          p,
	})
}

func (h *Handler) ListSessions(w http.ResponseWriter, r *http.Request) {
	p, ok := PrincipalFromContext(r.Context())
	if !ok {
		writeAuthError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	rows, err := h.db.QueryContext(r.Context(), `
		SELECT id, COALESCE(user_agent, ''), expires_at, created_at
		FROM sessions WHERE user_id = ? ORDER BY created_at DESC`, p.ID,
	)
	if err != nil {
		writeAuthError(w, http.StatusInternalServerError, "db_error", "failed to load sessions")
		return
	}
	defer func() { _ = rows.Close() }()

	type sessionItem struct {
		ID        string `json:"id"`
		UserAgent string `json:"userAgent"`
		ExpiresAt string `json:"expiresAt"`
		CreatedAt string `json:"createdAt"`
		Current   bool   `json:"current"`
	}
	items := make([]sessionItem, 0)
	for rows.Next() {
		var s sessionItem
		if err := rows.Scan(&s.ID, &s.UserAgent, &s.ExpiresAt, &s.CreatedAt); err == nil {
			s.Current = s.ID == p.SessionID
			items = append(items, s)
		}
	}
	writeAuthJSON(w, http.StatusOK, map[string]any{"sessions": items})
}

func (h *Handler) RevokeSessionByID(w http.ResponseWriter, r *http.Request) {
	p, ok := PrincipalFromContext(r.Context())
	if !ok {
		writeAuthError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	sid := chi.URLParam(r, "id")
	if err := h.sessions.RevokeSession(r.Context(), sid, p.ID); err != nil {
		writeAuthError(w, http.StatusInternalServerError, "db_error", "failed to revoke session")
		return
	}
	if sid == p.SessionID {
		h.sessions.ClearCookie(w)
	}
	writeAuthJSON(w, http.StatusOK, map[string]any{"ok": true})
}

type changePasswordRequest struct {
	CurrentPassword string `json:"currentPassword"`
	NewPassword     string `json:"newPassword"`
}

func (h *Handler) ChangePassword(w http.ResponseWriter, r *http.Request) {
	p, ok := PrincipalFromContext(r.Context())
	if !ok {
		writeAuthError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	var req changePasswordRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16*1024)).Decode(&req); err != nil {
		writeAuthError(w, http.StatusBadRequest, "invalid_json", "invalid request body")
		return
	}
	var currentHash string
	if err := h.db.QueryRowContext(r.Context(), `SELECT password_hash FROM users WHERE id = ?`, p.ID).Scan(&currentHash); err != nil {
		writeAuthError(w, http.StatusInternalServerError, "db_error", "failed to load user")
		return
	}
	valid, err := VerifyPassword(req.CurrentPassword, currentHash)
	if err != nil || !valid {
		writeAuthError(w, http.StatusUnauthorized, "invalid_credentials", "current password is incorrect")
		return
	}
	newHash, err := HashPassword(req.NewPassword)
	if err != nil {
		writeAuthError(w, http.StatusBadRequest, "weak_password", err.Error())
		return
	}
	if _, err := h.db.ExecContext(r.Context(), `UPDATE users SET password_hash = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`, newHash, p.ID); err != nil {
		writeAuthError(w, http.StatusInternalServerError, "db_error", "failed to update password")
		return
	}
	_ = h.sessions.RevokeAllSessions(r.Context(), p.ID)
	_, rawToken, csrfToken, err := h.sessions.CreateSession(r.Context(), p.ID, r.UserAgent(), HashToken(security.ClientIP(r)))
	if err == nil {
		h.sessions.SetCookie(w, rawToken)
	}
	writeAuthJSON(w, http.StatusOK, map[string]any{"ok": true, "csrfToken": csrfToken})
}

func writeAuthJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}
