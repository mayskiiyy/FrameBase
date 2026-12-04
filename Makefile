.PHONY: dev-api dev-web test-api test-web build-api build-web lint-web typecheck-web check-i18n

dev-api:
	cd apps/api && go run ./cmd/server

dev-web:
	cd apps/web && npm run dev

test-api:
	cd apps/api && go test -race ./...

test-web:
	cd apps/web && npm test

build-api:
	cd apps/api && go build -o bin/server ./cmd/server && go build -o bin/admin ./cmd/admin

build-web:
	cd apps/web && npm run build

lint-web:
	cd apps/web && npm run lint

typecheck-web:
	cd apps/web && npm run typecheck

check-i18n:
	node scripts/check-i18n.mjs
