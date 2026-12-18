package bootstrap

import (
	"database/sql"
	"net/http"
	"time"

	"github.com/mayskiiyy/framebase/apps/api/internal/platform"
	"github.com/mayskiiyy/framebase/apps/api/internal/providers"
	"github.com/mayskiiyy/framebase/apps/api/internal/providers/artic"
	"github.com/mayskiiyy/framebase/apps/api/internal/providers/cleveland"
	"github.com/mayskiiyy/framebase/apps/api/internal/providers/met"
	"github.com/mayskiiyy/framebase/apps/api/internal/providers/nasa"
	"github.com/mayskiiyy/framebase/apps/api/internal/providers/native"
	"github.com/mayskiiyy/framebase/apps/api/internal/providers/openverse"
	"github.com/mayskiiyy/framebase/apps/api/internal/providers/smithsonian"
	"github.com/mayskiiyy/framebase/apps/api/internal/providers/unsplash"
	"github.com/mayskiiyy/framebase/apps/api/internal/providers/wikimedia"
	"github.com/mayskiiyy/framebase/apps/api/internal/security"
)

func BuildRegistry(cfg platform.Config, db *sql.DB) *providers.Registry {
	return BuildRegistryWithClient(cfg, db, security.NewSafeHTTPClient(4*time.Second))
}

func BuildRegistryWithClient(cfg platform.Config, db *sql.DB, client *http.Client) *providers.Registry {
	reg := providers.NewRegistry(cfg.UnsplashApproved)
	if db != nil {
		reg.Register(native.New(db), true, true)
	}
	reg.Register(openverse.New("", client), true, true)
	reg.Register(wikimedia.New("", client), true, true)
	reg.Register(nasa.New("", client), true, true)
	reg.Register(artic.New("", client), false, true)
	reg.Register(met.New("", client), true, true)
	reg.Register(smithsonian.New("", cfg.SmithsonianAPIKey, client), cfg.SmithsonianAPIKey != "", true)
	reg.Register(cleveland.New("", client), true, true)
	reg.Register(unsplash.New("", cfg.UnsplashAccessKey, cfg.UnsplashApproved, client), cfg.UnsplashApproved && cfg.UnsplashAccessKey != "", cfg.UnsplashApproved)
	return reg
}
