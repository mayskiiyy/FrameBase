package auth

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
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
	db                       *sql.DB
	sessions                 *SessionManager
	limiter                  *security.RateLimiter
	registrationEnabled      bool
	turnstileSiteKey         string
	turnstileSecretKey       string
	mailer                   *Mailer
	publicBaseURL            string
	requireEmailVerification bool
}

func NewHandler(db *sql.DB, sessions *SessionManager, limiter *security.RateLimiter, registrationEnabled bool) *Handler {
	return &Handler{
		db:                  db,
		sessions:            sessions,
		limiter:             limiter,
		registrationEnabled: registrationEnabled,
	}
}

func (h *Handler) WithTurnstile(siteKey, secretKey string) *Handler {
	h.turnstileSiteKey = strings.TrimSpace(siteKey)
	h.turnstileSecretKey = strings.TrimSpace(secretKey)
	return h
}

func (h *Handler) WithMailer(mailer *Mailer, publicBaseURL string) *Handler {
	h.mailer = mailer
	h.publicBaseURL = strings.TrimRight(strings.TrimSpace(publicBaseURL), "/")
	if h.publicBaseURL == "" {
		h.publicBaseURL = "http://localhost:3000"
	}
	h.requireEmailVerification = mailer != nil && mailer.Enabled()
	return h
}

func (h *Handler) Config(w http.ResponseWriter, r *http.Request) {
	writeAuthJSON(w, http.StatusOK, map[string]any{
		"registrationEnabled":      h.registrationEnabled,
		"turnstileEnabled":         h.turnstileSecretKey != "" && h.turnstileSiteKey != "",
		"turnstileSiteKey":         h.turnstileSiteKey,
		"emailVerificationEnabled": h.requireEmailVerification,
	})
}

type registerRequest struct {
	Email          string `json:"email"`
	Username       string `json:"username"`
	DisplayName    string `json:"displayName"`
	Password       string `json:"password"`
	Locale         string `json:"locale"`
	TurnstileToken string `json:"turnstileToken"`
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
	if h.turnstileSecretKey != "" && !security.VerifyTurnstile(r.Context(), h.turnstileSecretKey, req.TurnstileToken, security.ClientIP(r)) {
		writeAuthError(w, http.StatusForbidden, "turnstile_failed", "human verification failed")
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

	if h.requireEmailVerification {
		rawVerifyToken, err := h.issueVerificationTokenTx(r.Context(), tx, userID)
		if err != nil {
			writeAuthError(w, http.StatusInternalServerError, "db_error", "failed to create verification token")
			return
		}
		locale := normalizeLocale(req.Locale)
		verifyURL := fmt.Sprintf("%s/%s/verify-email?token=%s", h.publicBaseURL, locale, rawVerifyToken)
		if err := h.mailer.SendVerificationEmail(r.Context(), email, displayName, verifyURL, locale); err != nil {
			writeAuthError(w, http.StatusBadGateway, "email_delivery_failed", "failed to send verification email")
			return
		}
	}

	if err := tx.Commit(); err != nil {
		writeAuthError(w, http.StatusInternalServerError, "db_error", "failed to commit registration")
		return
	}

	if h.requireEmailVerification {
		writeAuthJSON(w, http.StatusCreated, map[string]any{
			"authenticated":        false,
			"verificationRequired": true,
			"email":                email,
		})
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
	Identifier     string `json:"identifier"`
	Password       string `json:"password"`
	TurnstileToken string `json:"turnstileToken"`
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
	if h.turnstileSecretKey != "" && !security.VerifyTurnstile(r.Context(), h.turnstileSecretKey, req.TurnstileToken, security.ClientIP(r)) {
		writeAuthError(w, http.StatusForbidden, "turnstile_failed", "human verification failed")
		return
	}
	identifier := strings.ToLower(strings.TrimSpace(req.Identifier))
	if identifier == "" || req.Password == "" {
		writeAuthError(w, http.StatusBadRequest, "missing_credentials", "identifier and password are required")
		return
	}

	var (
		p               UserPrincipal
		pwHash          string
		isBlocked       int
		emailVerifiedAt sql.NullString
	)
	err := h.db.QueryRowContext(r.Context(), `
		SELECT id, email, username, display_name, role, password_hash, is_blocked, email_verified_at
		FROM users
		WHERE email = ? OR username = ?
		LIMIT 1`, identifier, identifier,
	).Scan(&p.ID, &p.Email, &p.Username, &p.DisplayName, &p.Role, &pwHash, &isBlocked, &emailVerifiedAt)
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
	if h.requireEmailVerification && (!emailVerifiedAt.Valid || strings.TrimSpace(emailVerifiedAt.String) == "") {
		writeAuthError(w, http.StatusForbidden, "email_not_verified", "please verify your email address before signing in")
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
	w.Header().Set("Cache-Control", "private, no-cache")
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

type verifyEmailRequest struct {
	Token string `json:"token"`
}

func (h *Handler) VerifyEmail(w http.ResponseWriter, r *http.Request) {
	var req verifyEmailRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8*1024)).Decode(&req); err != nil {
		writeAuthError(w, http.StatusBadRequest, "invalid_json", "invalid request body")
		return
	}
	rawToken := strings.TrimSpace(req.Token)
	if rawToken == "" {
		writeAuthError(w, http.StatusBadRequest, "missing_token", "verification token is required")
		return
	}
	tokenHash := HashToken(rawToken)

	tx, err := h.db.BeginTx(r.Context(), nil)
	if err != nil {
		writeAuthError(w, http.StatusInternalServerError, "db_error", "failed to start transaction")
		return
	}
	defer func() { _ = tx.Rollback() }()

	var (
		tokenID   string
		userID    string
		expiresAt string
		usedAt    sql.NullString
	)
	err = tx.QueryRowContext(r.Context(), `
		SELECT id, user_id, expires_at, used_at
		FROM email_verification_tokens
		WHERE token_hash = ?
		LIMIT 1`, tokenHash,
	).Scan(&tokenID, &userID, &expiresAt, &usedAt)
	if err != nil {
		writeAuthError(w, http.StatusBadRequest, "invalid_token", "invalid or expired verification token")
		return
	}
	if usedAt.Valid && strings.TrimSpace(usedAt.String) != "" {
		writeAuthError(w, http.StatusBadRequest, "token_used", "verification token has already been used")
		return
	}
	exp, err := time.Parse(time.RFC3339Nano, expiresAt)
	if err != nil || time.Now().UTC().After(exp) {
		writeAuthError(w, http.StatusBadRequest, "token_expired", "verification token has expired")
		return
	}

	if _, err := tx.ExecContext(r.Context(),
		`UPDATE email_verification_tokens SET used_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`, tokenID,
	); err != nil {
		writeAuthError(w, http.StatusInternalServerError, "db_error", "failed to mark token used")
		return
	}
	if _, err := tx.ExecContext(r.Context(),
		`UPDATE users SET email_verified_at = COALESCE(email_verified_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`, userID,
	); err != nil {
		writeAuthError(w, http.StatusInternalServerError, "db_error", "failed to verify email")
		return
	}

	var p UserPrincipal
	err = tx.QueryRowContext(r.Context(), `
		SELECT id, email, username, display_name, role
		FROM users
		WHERE id = ?
		LIMIT 1`, userID,
	).Scan(&p.ID, &p.Email, &p.Username, &p.DisplayName, &p.Role)
	if err != nil {
		writeAuthError(w, http.StatusInternalServerError, "db_error", "failed to load verified user")
		return
	}

	if err := tx.Commit(); err != nil {
		writeAuthError(w, http.StatusInternalServerError, "db_error", "failed to commit verification")
		return
	}

	_, sessionRaw, csrfToken, err := h.sessions.CreateSession(r.Context(), p.ID, r.UserAgent(), HashToken(security.ClientIP(r)))
	if err == nil {
		h.sessions.SetCookie(w, sessionRaw)
	}
	writeAuthJSON(w, http.StatusOK, map[string]any{
		"verified":      true,
		"authenticated": err == nil,
		"csrfToken":     csrfToken,
		"user":          p,
	})
}

type resendVerificationRequest struct {
	Email          string `json:"email"`
	Locale         string `json:"locale"`
	TurnstileToken string `json:"turnstileToken"`
}

func (h *Handler) ResendVerification(w http.ResponseWriter, r *http.Request) {
	ipKey := "resend_verify:" + security.ClientIP(r)
	if !h.limiter.Allow(ipKey, 3, 15*time.Minute) {
		writeAuthError(w, http.StatusTooManyRequests, "rate_limited", "too many verification requests")
		return
	}

	var req resendVerificationRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16*1024)).Decode(&req); err != nil {
		writeAuthError(w, http.StatusBadRequest, "invalid_json", "invalid request body")
		return
	}
	if h.turnstileSecretKey != "" && strings.TrimSpace(req.TurnstileToken) != "" &&
		!security.VerifyTurnstile(r.Context(), h.turnstileSecretKey, req.TurnstileToken, security.ClientIP(r)) {
		writeAuthError(w, http.StatusForbidden, "turnstile_failed", "human verification failed")
		return
	}

	email := strings.ToLower(strings.TrimSpace(req.Email))
	if email == "" || !h.requireEmailVerification {
		writeAuthJSON(w, http.StatusOK, map[string]any{"sent": true})
		return
	}

	var (
		userID          string
		displayName     string
		emailVerifiedAt sql.NullString
	)
	err := h.db.QueryRowContext(r.Context(), `
		SELECT id, display_name, email_verified_at
		FROM users
		WHERE email = ? OR username = ?
		LIMIT 1`, email, email,
	).Scan(&userID, &displayName, &emailVerifiedAt)
	if err != nil || (emailVerifiedAt.Valid && strings.TrimSpace(emailVerifiedAt.String) != "") {
		writeAuthJSON(w, http.StatusOK, map[string]any{"sent": true})
		return
	}

	tx, err := h.db.BeginTx(r.Context(), nil)
	if err != nil {
		writeAuthError(w, http.StatusInternalServerError, "db_error", "failed to start transaction")
		return
	}
	defer func() { _ = tx.Rollback() }()

	_, _ = tx.ExecContext(r.Context(),
		`UPDATE email_verification_tokens SET used_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE user_id = ? AND used_at IS NULL`, userID,
	)
	rawToken, err := h.issueVerificationTokenTx(r.Context(), tx, userID)
	if err != nil {
		writeAuthError(w, http.StatusInternalServerError, "db_error", "failed to create verification token")
		return
	}
	locale := normalizeLocale(req.Locale)
	verifyURL := fmt.Sprintf("%s/%s/verify-email?token=%s", h.publicBaseURL, locale, rawToken)

	var targetEmail string
	_ = tx.QueryRowContext(r.Context(), `SELECT email FROM users WHERE id = ?`, userID).Scan(&targetEmail)
	if targetEmail == "" {
		targetEmail = email
	}
	if err := h.mailer.SendVerificationEmail(r.Context(), targetEmail, displayName, verifyURL, locale); err != nil {
		writeAuthError(w, http.StatusBadGateway, "email_delivery_failed", "failed to send verification email")
		return
	}
	if err := tx.Commit(); err != nil {
		writeAuthError(w, http.StatusInternalServerError, "db_error", "failed to commit verification token")
		return
	}
	writeAuthJSON(w, http.StatusOK, map[string]any{"sent": true})
}

func (h *Handler) issueVerificationTokenTx(ctx context.Context, tx *sql.Tx, userID string) (string, error) {
	tokenID, _, err := NewRandomToken(16)
	if err != nil {
		return "", err
	}
	rawToken, tokenHash, err := NewRandomToken(32)
	if err != nil {
		return "", err
	}
	expiresAt := time.Now().UTC().Add(24 * time.Hour).Format(time.RFC3339Nano)
	_, err = tx.ExecContext(ctx,
		`INSERT INTO email_verification_tokens (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)`,
		tokenID, userID, tokenHash, expiresAt,
	)
	if err != nil {
		return "", err
	}
	return rawToken, nil
}

func normalizeLocale(locale string) string {
	switch strings.ToLower(strings.TrimSpace(locale)) {
	case "ru", "uk", "pl", "en":
		return strings.ToLower(strings.TrimSpace(locale))
	default:
		return "en"
	}
}

func writeAuthJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}
