package search

import (
	"net/url"
	"strings"

	"github.com/mayskiiyy/framebase/apps/api/internal/providers"
)

type Bucket struct {
	ProviderID string
	Weight     int
	Items      []providers.ImageAsset
}

func FilterAndDeduplicate(items []providers.ImageAsset, req providers.SearchRequest, seenKeys map[string]struct{}) []providers.ImageAsset {
	out := make([]providers.ImageAsset, 0, len(items))
	for _, item := range items {
		if !matchesFilters(item, req) {
			continue
		}
		idKey := item.Provider + ":" + item.ExternalID
		if _, exists := seenKeys[idKey]; exists {
			continue
		}
		canonURL := canonicalizeURL(item.OriginalURL)
		if canonURL != "" {
			if _, exists := seenKeys["url:"+canonURL]; exists {
				continue
			}
		}
		if item.SourceHash != nil && *item.SourceHash != "" {
			if _, exists := seenKeys["hash:"+*item.SourceHash]; exists {
				continue
			}
		}
		titleAuthorKey := canonicalTitleAuthor(item)
		if titleAuthorKey != "" {
			if _, exists := seenKeys["ta:"+titleAuthorKey]; exists {
				continue
			}
		}

		seenKeys[idKey] = struct{}{}
		if canonURL != "" {
			seenKeys["url:"+canonURL] = struct{}{}
		}
		if item.SourceHash != nil && *item.SourceHash != "" {
			seenKeys["hash:"+*item.SourceHash] = struct{}{}
		}
		if titleAuthorKey != "" {
			seenKeys["ta:"+titleAuthorKey] = struct{}{}
		}
		out = append(out, item)
	}
	return out
}

func WeightedMerge(buckets []Bucket, limit int) []providers.ImageAsset {
	if limit <= 0 {
		limit = 24
	}
	offsets := make([]int, len(buckets))
	out := make([]providers.ImageAsset, 0, limit)

	for len(out) < limit {
		progressed := false
		for i, b := range buckets {
			if offsets[i] >= len(b.Items) {
				continue
			}
			quota := weightQuota(b.Weight)
			for q := 0; q < quota && offsets[i] < len(b.Items) && len(out) < limit; q++ {
				out = append(out, b.Items[offsets[i]])
				offsets[i]++
				progressed = true
			}
		}
		if !progressed {
			break
		}
	}
	return out
}

func weightQuota(weight int) int {
	if weight >= 20 {
		return 3
	}
	if weight >= 12 {
		return 2
	}
	return 1
}

func matchesFilters(item providers.ImageAsset, req providers.SearchRequest) bool {
	if req.SafeSearch && item.Maturity != "safe" {
		return false
	}
	if req.Commercial == "allowed" && item.License.CommercialUse != "allowed" {
		return false
	}
	if req.Orientation != "" {
		if item.Width == nil || item.Height == nil || *item.Width <= 0 || *item.Height <= 0 {
			return false
		}
		w, h := *item.Width, *item.Height
		switch req.Orientation {
		case "horizontal", "landscape":
			if w <= h {
				return false
			}
		case "vertical", "portrait":
			if h <= w {
				return false
			}
		case "square":
			ratio := float64(w) / float64(h)
			if ratio < 0.9 || ratio > 1.1 {
				return false
			}
		}
	}
	if req.Format != "" {
		if item.Format == nil || !strings.EqualFold(*item.Format, req.Format) {
			return false
		}
	}
	if req.License != "" && !strings.EqualFold(item.License.Code, req.License) {
		return false
	}
	return true
}

func canonicalURL(raw string) string {
	return canonicalizeURL(raw)
}

func canonicalTitleAuthor(item providers.ImageAsset) string {
	if item.Title == nil {
		return ""
	}
	title := strings.ToLower(strings.TrimSpace(*item.Title))
	if title == "" || title == "untitled" {
		return ""
	}
	author := ""
	if item.AuthorName != nil {
		author = strings.ToLower(strings.TrimSpace(*item.AuthorName))
	}
	return title + "::" + author
}

func canonicalizeURL(raw string) string {
	parsed, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || parsed.Host == "" {
		return ""
	}
	return strings.ToLower(parsed.Host) + parsed.Path
}
