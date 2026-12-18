package main

import (
	"context"
	"flag"
	"fmt"
	"os"

	"github.com/mayskiiyy/framebase/apps/api/internal/auth"
	"github.com/mayskiiyy/framebase/apps/api/internal/platform"
	"github.com/mayskiiyy/framebase/apps/api/internal/providers/bootstrap"
	"github.com/mayskiiyy/framebase/apps/api/migrations"
)

func main() {
	cmd := flag.String("cmd", "integrity-check", "command: migrate | integrity-check | provider-status | promote-user")
	username := flag.String("username", "", "username for promote-user")
	role := flag.String("role", "admin", "role for promote-user: user | moderator | admin | root")
	flag.Parse()

	cfg := platform.LoadConfig()
	if err := platform.EnsureRuntimeDirs(cfg); err != nil {
		fmt.Fprintf(os.Stderr, "runtime dir error: %v\n", err)
		os.Exit(1)
	}

	ctx := context.Background()
	db, err := platform.OpenSQLite(ctx, cfg.SQLitePath, migrations.FS)
	if err != nil {
		fmt.Fprintf(os.Stderr, "sqlite error: %v\n", err)
		os.Exit(1)
	}
	defer func() { _ = db.Close() }()

	switch *cmd {
	case "migrate":
		fmt.Println("migrations applied")
	case "integrity-check":
		res, err := platform.IntegrityCheckSQLite(ctx, db)
		if err != nil {
			fmt.Fprintf(os.Stderr, "integrity check error: %v\n", err)
			os.Exit(1)
		}
		fmt.Printf("sqlite integrity_check: %s\n", res)
	case "provider-status":
		reg := bootstrap.BuildRegistry(cfg, db)
		for _, p := range reg.List() {
			fmt.Printf("%s enabled=%v approved=%v weight=%d\n", p.ID, p.Enabled, p.Approved, p.Weight)
		}
	case "promote-user":
		if *username == "" || !auth.IsValidRole(*role) {
			fmt.Fprintln(os.Stderr, "valid -username and -role required")
			os.Exit(2)
		}
		res, err := db.ExecContext(ctx, `UPDATE users SET role = ? WHERE username = ?`, *role, *username)
		if err != nil {
			fmt.Fprintf(os.Stderr, "promote error: %v\n", err)
			os.Exit(1)
		}
		n, _ := res.RowsAffected()
		if n == 0 {
			fmt.Fprintf(os.Stderr, "user %s not found\n", *username)
			os.Exit(1)
		}
		fmt.Printf("user %s promoted to %s\n", *username, *role)
	default:
		fmt.Fprintf(os.Stderr, "unknown command: %s\n", *cmd)
		os.Exit(2)
	}
}
