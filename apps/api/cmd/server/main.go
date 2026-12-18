package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/mayskiiyy/framebase/apps/api/internal/admin"
	"github.com/mayskiiyy/framebase/apps/api/internal/auth"
	"github.com/mayskiiyy/framebase/apps/api/internal/authors"
	"github.com/mayskiiyy/framebase/apps/api/internal/library"
	"github.com/mayskiiyy/framebase/apps/api/internal/media/processor"
	"github.com/mayskiiyy/framebase/apps/api/internal/media/storage"
	"github.com/mayskiiyy/framebase/apps/api/internal/moderation"
	"github.com/mayskiiyy/framebase/apps/api/internal/notifications"
	"github.com/mayskiiyy/framebase/apps/api/internal/platform"
	"github.com/mayskiiyy/framebase/apps/api/internal/providers/bootstrap"
	"github.com/mayskiiyy/framebase/apps/api/internal/search"
	"github.com/mayskiiyy/framebase/apps/api/internal/security"
	"github.com/mayskiiyy/framebase/apps/api/internal/system"
	"github.com/mayskiiyy/framebase/apps/api/internal/uploads"
	"github.com/mayskiiyy/framebase/apps/api/internal/users"
	"github.com/mayskiiyy/framebase/apps/api/migrations"
)

func main() {
	healthcheck := flag.Bool("healthcheck", false, "run local healthcheck probe")
	flag.Parse()

	cfg := platform.LoadConfig()
	if *healthcheck {
		os.Exit(runHealthcheck(cfg.AppPort))
	}

	logger := platform.NewLogger(cfg.AppEnv)
	if err := platform.EnsureRuntimeDirs(cfg); err != nil {
		logger.Error("runtime directory setup failed", "error", err)
		os.Exit(1)
	}

	ctx := context.Background()
	db, err := platform.OpenSQLite(ctx, cfg.SQLitePath, migrations.FS)
	if err != nil {
		logger.Error("sqlite initialization failed", "error", err)
		os.Exit(1)
	}
	defer func() { _ = db.Close() }()

	localStore, err := storage.NewLocalStorage(cfg.MediaRoot)
	if err != nil {
		logger.Error("media storage initialization failed", "error", err)
		os.Exit(1)
	}

	valkeyStore, err := platform.NewValkeyStore(cfg.ValkeyAddr, cfg.ValkeyPassword, cfg.ValkeyDB)
	if err != nil {
		logger.Warn("valkey initialization warning", "error", err)
	}
	defer valkeyStore.Close()

	registry := bootstrap.BuildRegistry(cfg, db)
	searchSvc := search.NewService(registry, valkeyStore)
	limiter := security.NewRateLimiter()
	sessionMgr := auth.NewSessionManager(db, cfg.SessionSecret, cfg.AppEnv == "production")
	procSvc := processor.NewService(localStore, 2)

	sysHandler := system.NewHandler(cfg.Version, db, valkeyStore, registry, searchSvc)
	mailer := auth.NewMailer(cfg.ResendAPIKey, cfg.ResendFrom)
	authHandler := auth.NewHandler(db, sessionMgr, limiter, cfg.PublicRegistrationEnabled).
		WithTurnstile(cfg.TurnstileSiteKey, cfg.TurnstileSecretKey).
		WithMailer(mailer, cfg.PublicBaseURL)
	userHandler := users.NewHandler(db)
	authorHandler := authors.NewHandler(db, registry, searchSvc)
	uploadHandler := uploads.NewHandler(db, localStore, procSvc, searchSvc, limiter)
	modHandler := moderation.NewHandler(db, searchSvc, limiter)
	adminHandler := admin.NewHandler(db, sessionMgr)
	notifHandler := notifications.NewHandler(db)
	libHandler := library.NewHandler(db, searchSvc)

	router := chi.NewRouter()
	router.Use(middleware.RequestID)
	router.Use(middleware.RealIP)
	router.Use(middleware.Recoverer)
	router.Use(securityHeaders)
	router.Use(auth.OptionalAuth(sessionMgr))
	router.Use(auth.RequireCSRF(sessionMgr))

	router.Route("/api/v1", func(r chi.Router) {
		r.Get("/health/live", sysHandler.Live)
		r.Get("/health/ready", sysHandler.Ready)
		r.Get("/providers", sysHandler.ListProviders)
		r.Get("/search", sysHandler.Search)
		r.Get("/discover", sysHandler.Discover)
		r.Get("/assets/{id}", sysHandler.GetAsset)
		r.Get("/assets/{id}/similar", sysHandler.GetSimilarAssets)
		r.Get("/assets/{id}/attribution", sysHandler.GetAssetAttribution)
		r.Get("/media/{bucket}/{file}", uploadHandler.ServeMedia)

		r.Get("/auth/config", authHandler.Config)
		r.Post("/auth/register", authHandler.Register)
		r.Post("/auth/login", authHandler.Login)
		r.Post("/auth/verify-email", authHandler.VerifyEmail)
		r.Post("/auth/resend-verification", authHandler.ResendVerification)
		r.Post("/auth/logout", authHandler.Logout)
		r.Get("/auth/session", authHandler.Session)

		r.Get("/authors/{id}", authorHandler.GetAuthor)
		r.Get("/authors/{id}/assets", authorHandler.GetAuthorAssets)
		r.Get("/collections/public", libHandler.ListPublicCollections)
		r.Get("/collections/{id}", libHandler.GetCollection)
		r.Post("/reports", modHandler.CreateReport)

		r.Group(func(protected chi.Router) {
			protected.Use(auth.RequireAuth)

			protected.Post("/auth/logout-all", authHandler.LogoutAll)
			protected.Get("/auth/sessions", authHandler.ListSessions)
			protected.Delete("/auth/sessions/{id}", authHandler.RevokeSessionByID)
			protected.Post("/auth/change-password", authHandler.ChangePassword)

			protected.Get("/me", userHandler.GetMe)
			protected.Patch("/me", userHandler.UpdateMe)
			protected.Delete("/me", userHandler.DeleteMe)
			protected.Post("/me/export", userHandler.ExportData)
			protected.Get("/me/settings", userHandler.GetSettings)
			protected.Patch("/me/settings", userHandler.UpdateSettings)
			protected.Get("/me/likes", userHandler.GetLikes)
			protected.Put("/me/likes/{assetId}", userHandler.PutLike)
			protected.Delete("/me/likes/{assetId}", userHandler.DeleteLike)
			protected.Get("/me/favorites", libHandler.ListFavorites)
			protected.Put("/me/favorites/{assetId}", libHandler.PutFavorite)
			protected.Delete("/me/favorites/{assetId}", libHandler.DeleteFavorite)
			protected.Post("/me/favorites/sync", libHandler.SyncFavorites)
			protected.Get("/me/collections", libHandler.ListMyCollections)
			protected.Post("/collections", libHandler.CreateCollection)
			protected.Patch("/collections/{id}", libHandler.UpdateCollection)
			protected.Delete("/collections/{id}", libHandler.DeleteCollection)
			protected.Post("/collections/{id}/items", libHandler.AddCollectionItem)
			protected.Patch("/collections/{id}/items/{itemId}", libHandler.UpdateCollectionItem)
			protected.Delete("/collections/{id}/items/{itemId}", libHandler.DeleteCollectionItem)
			protected.Get("/me/history", libHandler.GetHistory)
			protected.Post("/me/history/search", libHandler.RecordSearch)
			protected.Post("/me/history/view", libHandler.RecordView)
			protected.Post("/me/history/download", libHandler.RecordDownload)
			protected.Delete("/me/history/search/{id}", libHandler.DeleteSearchEntry)
			protected.Delete("/me/history", libHandler.ClearHistory)
			protected.Get("/me/notifications", notifHandler.List)
			protected.Patch("/me/notifications/{id}", notifHandler.MarkRead)

			protected.Get("/me/following", authorHandler.ListFollowing)
			protected.Get("/me/feed", authorHandler.Feed)
			protected.Put("/me/following/{authorId}", authorHandler.Follow)
			protected.Delete("/me/following/{authorId}", authorHandler.Unfollow)

			protected.Post("/uploads", uploadHandler.UploadFile)
			protected.Get("/uploads/{id}", uploadHandler.GetUpload)
			protected.Delete("/uploads/{id}", uploadHandler.DeleteUpload)
			protected.Post("/photos", uploadHandler.CreatePhoto)
			protected.Patch("/photos/{id}", uploadHandler.UpdatePhoto)
			protected.Delete("/photos/{id}", uploadHandler.DeletePhoto)
			protected.Post("/photos/{id}/submit", uploadHandler.SubmitPhoto)
			protected.Post("/photos/{id}/hide", uploadHandler.HidePhoto)
			protected.Get("/me/photos", uploadHandler.ListMyPhotos)
			protected.Get("/me/storage", uploadHandler.GetStorage)
		})

		r.Group(func(mod chi.Router) {
			mod.Use(auth.RequireRole(auth.RoleModerator, auth.RoleAdmin, auth.RoleRoot))
			mod.Get("/admin/overview", adminHandler.Overview)
			mod.Get("/admin/reports", modHandler.ListReports)
			mod.Post("/admin/reports/{id}/resolve", modHandler.ResolveReport)
			mod.Get("/admin/moderation/queue", modHandler.Queue)
			mod.Post("/admin/moderation/{id}/approve", modHandler.Approve)
			mod.Post("/admin/moderation/{id}/reject", modHandler.Reject)
			mod.Post("/admin/assets/{id}/hide", modHandler.HideAsset)
			mod.Post("/admin/assets/{id}/restore", modHandler.RestoreAsset)
		})

		r.Group(func(adm chi.Router) {
			adm.Use(auth.RequireRole(auth.RoleAdmin, auth.RoleRoot))
			adm.Get("/admin/users", adminHandler.ListUsers)
			adm.Get("/admin/users/{id}", adminHandler.GetUser)
			adm.Patch("/admin/users/{id}", adminHandler.UpdateUser)
			adm.Post("/admin/users/{id}/revoke-sessions", adminHandler.RevokeUserSessions)
			adm.Post("/admin/users/{id}/reset-password", adminHandler.ResetUserPassword)
			adm.Delete("/admin/users/{id}", adminHandler.DeleteUser)
			adm.Get("/admin/audit", adminHandler.ListAuditLogs)
		})
	})

	srv := &http.Server{
		Addr:              ":" + cfg.AppPort,
		Handler:           router,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	errCh := make(chan error, 1)
	go func() {
		logger.Info("framebase api listening", "port", cfg.AppPort, "env", cfg.AppEnv)
		errCh <- srv.ListenAndServe()
	}()

	warmCtx, warmCancel := context.WithCancel(context.Background())
	defer warmCancel()
	go func() {
		count := searchSvc.WarmCache(warmCtx)
		logger.Info("search cache warmed", "items", count)
		ticker := time.NewTicker(45 * time.Minute)
		defer ticker.Stop()
		for {
			select {
			case <-warmCtx.Done():
				return
			case <-ticker.C:
				c := searchSvc.WarmCache(warmCtx)
				logger.Info("search cache refreshed", "items", c)
			}
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)

	select {
	case err := <-errCh:
		if err != nil && !errors.Is(err, http.ErrServerClosed) {
			logger.Error("server exited with error", "error", err)
			os.Exit(1)
		}
	case sig := <-stop:
		logger.Info("shutdown signal received", "signal", sig.String())
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := srv.Shutdown(shutdownCtx); err != nil {
			logger.Error("graceful shutdown failed", "error", err)
			os.Exit(1)
		}
	}
}

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
		next.ServeHTTP(w, r)
	})
}

func runHealthcheck(port string) int {
	client := &http.Client{Timeout: 3 * time.Second}
	resp, err := client.Get(fmt.Sprintf("http://127.0.0.1:%s/api/v1/health/live", port))
	if err != nil {
		return 1
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return 1
	}
	return 0
}
