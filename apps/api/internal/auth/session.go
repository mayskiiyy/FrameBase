package auth

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	"net/http"
	"strings"
	"time"
)

const SessionCookieName = "fb_session"

type UserPrincipal struct {
	ID          string `json:"id"`
	Email       string `json:"email"`
	Username    string `json:"username"`
	DisplayName string `json:"displayName"`
	Role        string `json:"role"`
	SessionID   string `json:"-"`
}

type contextKey string

const principalContextKey contextKey = "fb_principal"

func PrincipalFromContext(ctx context.Context) (*UserPrincipal, bool) {
	p, ok := ctx.Value(principalContextKey).(*UserPrincipal)
	return p, ok && p != nil
}

type SessionManager struct {
	db            *sql.DB
	sessionSecret []byte
	secureCookie  bool
	ttl           time.Duration
}

func NewSessionManager(db *sql.DB, secret string, secureCookie bool) *SessionManager {
	if strings.TrimSpace(secret) == "" {
		secret = "dev-insecure-change-me-in-production"
	}
	return &SessionManager{
		db:            db,
		sessionSecret: []byte(secret),
		secureCookie:  secureCookie,
		ttl:           7 * 24 * time.Hour,
	}
}

func (sm *SessionManager) CreateSession(ctx context.Context, userID, userAgent, ipHash string) (sessionID, rawToken, csrfToken string, err error) {
	sessionID, _, err = NewRandomToken(16)
	if err != nil {
		return "", "", "", err
	}
	rawToken, tokenHash, err := NewRandomToken(32)
	if err != nil {
		return "", "", "", err
	}
	expiresAt := time.Now().UTC().Add(sm.ttl).Format(time.RFC3339Nano)
	_, err = sm.db.ExecContext(ctx,
		`INSERT INTO sessions (id, user_id, token_hash, user_agent, ip_hash, expires_at) VALUES (?, ?, ?, ?, ?, ?)`,
		sessionID, userID, tokenHash, truncate(userAgent, 250), ipHash, expiresAt,
	)
	if err != nil {
		return "", "", "", err
	}
	return sessionID, rawToken, sm.CSRFTokenForSession(sessionID), nil
}

func (sm *SessionManager) AuthenticateRequest(r *http.Request) (*UserPrincipal, error) {
	cookie, err := r.Cookie(SessionCookieName)
	if err != nil || strings.TrimSpace(cookie.Value) == "" {
		return nil, errors.New("missing session cookie")
	}
	tokenHash := HashToken(cookie.Value)
	var (
		p         UserPrincipal
		expiresAt string
		isBlocked int
	)
	err = sm.db.QueryRowContext(r.Context(), `
		SELECT u.id, u.email, u.username, u.display_name, u.role, u.is_blocked, s.id, s.expires_at
		FROM sessions s
		INNER JOIN users u ON u.id = s.user_id
		WHERE s.token_hash = ?
		LIMIT 1`, tokenHash,
	).Scan(&p.ID, &p.Email, &p.Username, &p.DisplayName, &p.Role, &isBlocked, &p.SessionID, &expiresAt)
	if err != nil {
		return nil, err
	}
	if isBlocked != 0 {
		return nil, errors.New("account blocked")
	}
	exp, err := time.Parse(time.RFC3339Nano, expiresAt)
	if err != nil || time.Now().UTC().After(exp) {
		_, _ = sm.db.ExecContext(r.Context(), `DELETE FROM sessions WHERE id = ?`, p.SessionID)
		return nil, errors.New("session expired")
	}
	return &p, nil
}

func (sm *SessionManager) RevokeSession(ctx context.Context, sessionID, userID string) error {
	_, err := sm.db.ExecContext(ctx, `DELETE FROM sessions WHERE id = ? AND user_id = ?`, sessionID, userID)
	return err
}

func (sm *SessionManager) RevokeAllSessions(ctx context.Context, userID string) error {
	_, err := sm.db.ExecContext(ctx, `DELETE FROM sessions WHERE user_id = ?`, userID)
	return err
}

func (sm *SessionManager) CSRFTokenForSession(sessionID string) string {
	mac := hmac.New(sha256.New, sm.sessionSecret)
	_, _ = mac.Write([]byte("csrf:" + sessionID))
	return hex.EncodeToString(mac.Sum(nil))
}

func (sm *SessionManager) ValidateCSRF(sessionID, provided string) bool {
	if sessionID == "" || provided == "" {
		return false
	}
	expected := sm.CSRFTokenForSession(sessionID)
	return hmac.Equal([]byte(expected), []byte(provided))
}

func (sm *SessionManager) SetCookie(w http.ResponseWriter, rawToken string) {
	http.SetCookie(w, &http.Cookie{
		Name:     SessionCookieName,
		Value:    rawToken,
		Path:     "/",
		HttpOnly: true,
		Secure:   sm.secureCookie,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   int(sm.ttl.Seconds()),
	})
}

func (sm *SessionManager) ClearCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{
		Name:     SessionCookieName,
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		Secure:   sm.secureCookie,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   -1,
	})
}

func truncate(s string, max int) string {
	if len(s) <= max {
		return s
	}
	return s[:max]
}
