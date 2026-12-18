package auth

import (
	"context"
	"encoding/json"
	"net/http"
)

const (
	RoleUser      = "user"
	RoleModerator = "moderator"
	RoleAdmin     = "admin"
	RoleRoot      = "root"
)

func IsValidRole(role string) bool {
	switch role {
	case RoleUser, RoleModerator, RoleAdmin, RoleRoot:
		return true
	default:
		return false
	}
}

func IsModeratorOrHigher(role string) bool {
	return role == RoleModerator || role == RoleAdmin || role == RoleRoot
}

func IsAdminOrHigher(role string) bool {
	return role == RoleAdmin || role == RoleRoot
}

func IsRoot(role string) bool {
	return role == RoleRoot
}

func RoleRank(role string) int {
	switch role {
	case RoleRoot:
		return 3
	case RoleAdmin:
		return 2
	case RoleModerator:
		return 1
	case RoleUser:
		return 0
	default:
		return -1
	}
}

func OptionalAuth(sm *SessionManager) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if principal, err := sm.AuthenticateRequest(r); err == nil {
				ctx := context.WithValue(r.Context(), principalContextKey, principal)
				next.ServeHTTP(w, r.WithContext(ctx))
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func RequireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, ok := PrincipalFromContext(r.Context()); !ok {
			writeAuthError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func RequireCSRF(sm *SessionManager) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			switch r.Method {
			case http.MethodGet, http.MethodHead, http.MethodOptions:
				next.ServeHTTP(w, r)
				return
			}
			principal, ok := PrincipalFromContext(r.Context())
			if !ok {
				next.ServeHTTP(w, r)
				return
			}
			token := r.Header.Get("X-CSRF-Token")
			if !sm.ValidateCSRF(principal.SessionID, token) {
				writeAuthError(w, http.StatusForbidden, "invalid_csrf", "missing or invalid csrf token")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func RequireRole(allowed ...string) func(http.Handler) http.Handler {
	allowedSet := make(map[string]struct{}, len(allowed))
	for _, r := range allowed {
		allowedSet[r] = struct{}{}
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			principal, ok := PrincipalFromContext(r.Context())
			if !ok {
				writeAuthError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
				return
			}
			if _, permitted := allowedSet[principal.Role]; !permitted {
				writeAuthError(w, http.StatusForbidden, "forbidden", "insufficient permissions")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func writeAuthError(w http.ResponseWriter, status int, code, message string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]any{
		"error": map[string]string{
			"code":    code,
			"message": message,
		},
	})
}
