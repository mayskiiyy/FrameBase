package licensing

import (
	"fmt"
	"html"
	"strings"
)

type LicenseInfo struct {
	Code                 string  `json:"code"`
	Name                 string  `json:"name"`
	URL                  *string `json:"url"`
	CommercialUse        string  `json:"commercialUse"`
	ModificationsAllowed string  `json:"modificationsAllowed"`
	AttributionRequired  bool    `json:"attributionRequired"`
	Verified             bool    `json:"verified"`
}

func Resolve(code string, version string, rawURL string) LicenseInfo {
	norm := strings.ToLower(strings.TrimSpace(code))
	norm = strings.ReplaceAll(norm, "_", "-")
	ver := strings.TrimSpace(version)
	if ver == "" {
		ver = "4.0"
	}

	var u *string
	if strings.HasPrefix(strings.TrimSpace(rawURL), "http") {
		clean := strings.TrimSpace(rawURL)
		u = &clean
	}

	switch norm {
	case "cc0", "cc0-1.0":
		defaultURL := "https://creativecommons.org/publicdomain/zero/1.0/"
		if u == nil {
			u = &defaultURL
		}
		return LicenseInfo{
			Code:                 "cc0",
			Name:                 "CC0 1.0 Universal",
			URL:                  u,
			CommercialUse:        "allowed",
			ModificationsAllowed: "allowed",
			AttributionRequired:  false,
			Verified:             true,
		}
	case "pdm", "public-domain", "public domain", "publicdomain":
		defaultURL := "https://creativecommons.org/publicdomain/mark/1.0/"
		if u == nil {
			u = &defaultURL
		}
		return LicenseInfo{
			Code:                 "public_domain",
			Name:                 "Public Domain",
			URL:                  u,
			CommercialUse:        "allowed",
			ModificationsAllowed: "allowed",
			AttributionRequired:  false,
			Verified:             true,
		}
	case "by", "cc-by", "cc-by-4.0", "cc-by-3.0", "cc-by-2.0":
		defaultURL := fmt.Sprintf("https://creativecommons.org/licenses/by/%s/", ver)
		if u == nil {
			u = &defaultURL
		}
		return LicenseInfo{
			Code:                 "cc-by",
			Name:                 fmt.Sprintf("CC BY %s", ver),
			URL:                  u,
			CommercialUse:        "allowed",
			ModificationsAllowed: "allowed",
			AttributionRequired:  true,
			Verified:             true,
		}
	case "by-sa", "cc-by-sa", "cc-by-sa-4.0", "cc-by-sa-3.0":
		defaultURL := fmt.Sprintf("https://creativecommons.org/licenses/by-sa/%s/", ver)
		if u == nil {
			u = &defaultURL
		}
		return LicenseInfo{
			Code:                 "cc-by-sa",
			Name:                 fmt.Sprintf("CC BY-SA %s", ver),
			URL:                  u,
			CommercialUse:        "allowed",
			ModificationsAllowed: "share_alike",
			AttributionRequired:  true,
			Verified:             true,
		}
	case "by-nc", "cc-by-nc", "cc-by-nc-4.0":
		defaultURL := fmt.Sprintf("https://creativecommons.org/licenses/by-nc/%s/", ver)
		if u == nil {
			u = &defaultURL
		}
		return LicenseInfo{
			Code:                 "cc-by-nc",
			Name:                 fmt.Sprintf("CC BY-NC %s", ver),
			URL:                  u,
			CommercialUse:        "restricted",
			ModificationsAllowed: "non_commercial",
			AttributionRequired:  true,
			Verified:             true,
		}
	case "by-nc-sa", "cc-by-nc-sa", "cc-by-nc-sa-4.0":
		defaultURL := fmt.Sprintf("https://creativecommons.org/licenses/by-nc-sa/%s/", ver)
		if u == nil {
			u = &defaultURL
		}
		return LicenseInfo{
			Code:                 "cc-by-nc-sa",
			Name:                 fmt.Sprintf("CC BY-NC-SA %s", ver),
			URL:                  u,
			CommercialUse:        "restricted",
			ModificationsAllowed: "non_commercial",
			AttributionRequired:  true,
			Verified:             true,
		}
	case "by-nd", "cc-by-nd", "cc-by-nd-4.0":
		defaultURL := fmt.Sprintf("https://creativecommons.org/licenses/by-nd/%s/", ver)
		if u == nil {
			u = &defaultURL
		}
		return LicenseInfo{
			Code:                 "cc-by-nd",
			Name:                 fmt.Sprintf("CC BY-ND %s", ver),
			URL:                  u,
			CommercialUse:        "allowed",
			ModificationsAllowed: "none",
			AttributionRequired:  true,
			Verified:             true,
		}
	case "by-nc-nd", "cc-by-nc-nd", "cc-by-nc-nd-4.0":
		defaultURL := fmt.Sprintf("https://creativecommons.org/licenses/by-nc-nd/%s/", ver)
		if u == nil {
			u = &defaultURL
		}
		return LicenseInfo{
			Code:                 "cc-by-nc-nd",
			Name:                 fmt.Sprintf("CC BY-NC-ND %s", ver),
			URL:                  u,
			CommercialUse:        "restricted",
			ModificationsAllowed: "none",
			AttributionRequired:  true,
			Verified:             true,
		}
	case "nasa", "nasa-media-guidelines":
		defaultURL := "https://www.nasa.gov/nasa-brand-center/images-and-media/"
		if u == nil {
			u = &defaultURL
		}
		return LicenseInfo{
			Code:                 "nasa_guidelines",
			Name:                 "NASA Media Guidelines",
			URL:                  u,
			CommercialUse:        "restricted",
			ModificationsAllowed: "non_commercial",
			AttributionRequired:  true,
			Verified:             true,
		}
	case "unsplash":
		defaultURL := "https://unsplash.com/license"
		if u == nil {
			u = &defaultURL
		}
		return LicenseInfo{
			Code:                 "unsplash",
			Name:                 "Unsplash License",
			URL:                  u,
			CommercialUse:        "restricted",
			ModificationsAllowed: "allowed",
			AttributionRequired:  true,
			Verified:             true,
		}
	case "all-rights-reserved", "all_rights_reserved":
		return LicenseInfo{
			Code:                 "all_rights_reserved",
			Name:                 "All Rights Reserved",
			URL:                  u,
			CommercialUse:        "unconfirmed",
			ModificationsAllowed: "unconfirmed",
			AttributionRequired:  true,
			Verified:             true,
		}
	default:
		return LicenseInfo{
			Code:                 "unknown",
			Name:                 "Unknown License",
			URL:                  u,
			CommercialUse:        "unconfirmed",
			ModificationsAllowed: "unconfirmed",
			AttributionRequired:  true,
			Verified:             false,
		}
	}
}

type Attribution struct {
	PlainText string `json:"plainText"`
	Markdown  string `json:"markdown"`
	HTML      string `json:"html"`
}

func BuildAttribution(title, author, sourceName, sourceURL string, lic LicenseInfo) Attribution {
	cleanTitle := strings.TrimSpace(title)
	if cleanTitle == "" {
		cleanTitle = "Untitled"
	}
	cleanAuthor := strings.TrimSpace(author)
	if cleanAuthor == "" {
		cleanAuthor = "Unknown author"
	}
	cleanSource := strings.TrimSpace(sourceName)
	if cleanSource == "" {
		cleanSource = "Framebase"
	}
	licURL := ""
	if lic.URL != nil {
		licURL = *lic.URL
	}

	plain := fmt.Sprintf(`"%s" by %s via %s (%s)`, cleanTitle, cleanAuthor, cleanSource, lic.Name)
	if sourceURL != "" {
		plain += " — " + sourceURL
	}

	mdTitle := cleanTitle
	if sourceURL != "" {
		mdTitle = fmt.Sprintf("[%s](%s)", cleanTitle, sourceURL)
	}
	mdLic := lic.Name
	if licURL != "" {
		mdLic = fmt.Sprintf("[%s](%s)", lic.Name, licURL)
	}
	markdown := fmt.Sprintf(`"%s" by %s via %s (%s)`, mdTitle, cleanAuthor, cleanSource, mdLic)

	escTitle := html.EscapeString(cleanTitle)
	if sourceURL != "" {
		escTitle = fmt.Sprintf(`<a href="%s" rel="noopener noreferrer">%s</a>`, html.EscapeString(sourceURL), escTitle)
	}
	escLic := html.EscapeString(lic.Name)
	if licURL != "" {
		escLic = fmt.Sprintf(`<a href="%s" rel="license noopener noreferrer">%s</a>`, html.EscapeString(licURL), escLic)
	}
	htmlStr := fmt.Sprintf(`"%s" by %s via %s (%s)`, escTitle, html.EscapeString(cleanAuthor), html.EscapeString(cleanSource), escLic)

	return Attribution{
		PlainText: plain,
		Markdown:  markdown,
		HTML:      htmlStr,
	}
}
