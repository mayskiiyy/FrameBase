package platform

import (
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

type Config struct {
	AppEnv            string
	AppPort           string
	Version           string
	SQLitePath        string
	MediaRoot         string
	ValkeyAddr        string
	ValkeyPassword    string
	ValkeyDB          int
	SmithsonianAPIKey         string
	UnsplashApproved          bool
	UnsplashAccessKey         string
	SessionSecret             string
	PublicRegistrationEnabled bool
	TurnstileSiteKey          string
	TurnstileSecretKey        string
	ResendAPIKey              string
	ResendFrom                string
	PublicBaseURL             string
}

func LoadConfig() Config {
	env := getEnv("APP_ENV", "development")
	regDefault := env == "development"
	regRaw := strings.TrimSpace(os.Getenv("PUBLIC_REGISTRATION_ENABLED"))
	regEnabled := regDefault
	if regRaw != "" {
		regEnabled = strings.EqualFold(regRaw, "true")
	}
	return Config{
		AppEnv:                    env,
		AppPort:                   getEnv("APP_PORT", "8080"),
		Version:                   getEnv("APP_VERSION", "0.1.0"),
		SQLitePath:                getEnv("SQLITE_PATH", "./data/sqlite/framebase.db"),
		MediaRoot:                 getEnv("MEDIA_ROOT", "./data/media"),
		ValkeyAddr:                getEnv("VALKEY_ADDR", "localhost:6379"),
		ValkeyPassword:            os.Getenv("VALKEY_PASSWORD"),
		ValkeyDB:                  getEnvInt("VALKEY_DB", 0),
		SmithsonianAPIKey:         os.Getenv("SMITHSONIAN_API_KEY"),
		UnsplashApproved:          strings.EqualFold(os.Getenv("UNSPLASH_APPROVED"), "true"),
		UnsplashAccessKey:         os.Getenv("UNSPLASH_ACCESS_KEY"),
		SessionSecret:             getEnv("SESSION_SECRET", "dev-insecure-change-me-in-production"),
		PublicRegistrationEnabled: regEnabled,
		TurnstileSiteKey:          strings.TrimSpace(os.Getenv("TURNSTILE_SITE_KEY")),
		TurnstileSecretKey:        strings.TrimSpace(os.Getenv("TURNSTILE_SECRET_KEY")),
		ResendAPIKey:              strings.TrimSpace(os.Getenv("RESEND_API_KEY")),
		ResendFrom:                getEnv("RESEND_FROM", "Framebase <onboarding@resend.dev>"),
		PublicBaseURL:             getEnv("PUBLIC_BASE_URL", "http://localhost:3000"),
	}
}

func EnsureRuntimeDirs(cfg Config) error {
	dirs := []string{
		filepath.Dir(cfg.SQLitePath),
		filepath.Join(cfg.MediaRoot, "quarantine"),
		filepath.Join(cfg.MediaRoot, "originals"),
		filepath.Join(cfg.MediaRoot, "variants"),
		filepath.Join(cfg.MediaRoot, "avatars"),
		filepath.Join(cfg.MediaRoot, "temporary"),
	}
	for _, dir := range dirs {
		if err := os.MkdirAll(dir, 0o750); err != nil {
			return fmt.Errorf("create dir %s: %w", dir, err)
		}
	}
	return nil
}

func getEnv(key, fallback string) string {
	if val := strings.TrimSpace(os.Getenv(key)); val != "" {
		return val
	}
	return fallback
}

func getEnvInt(key string, fallback int) int {
	val := strings.TrimSpace(os.Getenv(key))
	if val == "" {
		return fallback
	}
	parsed, err := strconv.Atoi(val)
	if err != nil {
		return fallback
	}
	return parsed
}
