package providers

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/mayskiiyy/framebase/apps/api/internal/security"
)

const MaxAdapterBodyBytes = 4 * 1024 * 1024

func StrPtr(v string) *string {
	t := strings.TrimSpace(v)
	if t == "" {
		return nil
	}
	return &t
}

func SanitizedPtr(v string, maxRunes int) *string {
	t := security.SanitizePlainText(v, maxRunes)
	if t == "" {
		return nil
	}
	return &t
}

func IntPtr(v int) *int {
	if v <= 0 {
		return nil
	}
	return &v
}

func Int64Ptr(v int64) *int64 {
	if v <= 0 {
		return nil
	}
	return &v
}

func AspectPtr(w, h int) *float64 {
	if w <= 0 || h <= 0 {
		return nil
	}
	ratio := float64(w) / float64(h)
	return &ratio
}

func ParseOffsetCursor(cursor string, fallback int) int {
	if cursor == "" {
		return fallback
	}
	n, err := strconv.Atoi(cursor)
	if err != nil || n < 0 {
		return fallback
	}
	return n
}

func UpgradeToHTTPS(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if strings.HasPrefix(trimmed, "http://") {
		return "https://" + strings.TrimPrefix(trimmed, "http://")
	}
	return trimmed
}

func NowRFC3339() string {
	return time.Now().UTC().Format(time.RFC3339)
}

func FetchJSON(ctx context.Context, client *http.Client, req *http.Request, target any) error {
	resp, err := client.Do(req.WithContext(ctx))
	if err != nil {
		return err
	}
	defer func() { _ = resp.Body.Close() }()

	if resp.StatusCode == http.StatusNotFound {
		return ErrAssetNotFound
	}
	if resp.StatusCode == http.StatusTooManyRequests {
		return fmt.Errorf("rate limited (429, retry-after=%s)", resp.Header.Get("Retry-After"))
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("upstream status %d", resp.StatusCode)
	}

	body, err := security.ReadBoundedBody(ctx, resp.Body, MaxAdapterBodyBytes)
	if err != nil {
		return err
	}
	if err := json.Unmarshal(body, target); err != nil {
		return fmt.Errorf("decode json: %w", err)
	}
	return nil
}

func ExternalCapabilities(view, download, modify bool) AssetCapabilities {
	return AssetCapabilities{
		View:          view,
		Download:      download,
		Resize:        false,
		Convert:       false,
		Modify:        modify,
		CacheMetadata: true,
		CacheMedia:    false,
		AIAnalysis:    false,
		DirectURL:     true,
	}
}
