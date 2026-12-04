package security

import (
	"html"
	"regexp"
	"strings"
)

var (
	htmlTagPattern        = regexp.MustCompile(`(?s)<[^>]*>`)
	multiWhitespaceRegex  = regexp.MustCompile(`\s+`)
	scriptStyleBlockRegex = regexp.MustCompile(`(?is)<(script|style)[^>]*>.*?</(script|style)>`)
)

func SanitizePlainText(raw string, maxRunes int) string {
	if raw == "" {
		return ""
	}
	cleaned := scriptStyleBlockRegex.ReplaceAllString(raw, " ")
	cleaned = htmlTagPattern.ReplaceAllString(cleaned, " ")
	cleaned = html.UnescapeString(cleaned)
	cleaned = multiWhitespaceRegex.ReplaceAllString(strings.TrimSpace(cleaned), " ")
	if maxRunes > 0 {
		runes := []rune(cleaned)
		if len(runes) > maxRunes {
			return strings.TrimSpace(string(runes[:maxRunes]))
		}
	}
	return cleaned
}
