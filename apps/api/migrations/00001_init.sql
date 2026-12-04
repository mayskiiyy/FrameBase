-- +goose Up
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    username TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    email_verified_at TEXT,
    is_blocked INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS user_settings (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    locale TEXT NOT NULL DEFAULT 'en',
    theme TEXT NOT NULL DEFAULT 'system',
    gallery_mode TEXT NOT NULL DEFAULT 'masonry',
    safe_search INTEGER NOT NULL DEFAULT 1,
    infinite_scroll INTEGER NOT NULL DEFAULT 1,
    save_history INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    user_agent TEXT,
    ip_hash TEXT,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS providers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    approved INTEGER NOT NULL DEFAULT 1,
    weight INTEGER NOT NULL DEFAULT 10,
    timeout_ms INTEGER NOT NULL DEFAULT 4000,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT OR IGNORE INTO providers (id, name, enabled, approved, weight) VALUES
    ('native', 'Framebase', 1, 1, 15),
    ('openverse', 'Openverse', 1, 1, 25),
    ('wikimedia', 'Wikimedia Commons', 1, 1, 20),
    ('nasa', 'NASA Images', 1, 1, 8),
    ('artic', 'Art Institute of Chicago', 1, 1, 8),
    ('met', 'The Metropolitan Museum of Art', 1, 1, 8),
    ('smithsonian', 'Smithsonian Open Access', 1, 1, 6),
    ('cleveland', 'Cleveland Museum of Art', 1, 1, 5),
    ('unsplash', 'Unsplash', 0, 0, 20);

CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS category_translations (
    category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    locale TEXT NOT NULL,
    name TEXT NOT NULL,
    PRIMARY KEY (category_id, locale)
);

CREATE TABLE IF NOT EXISTS assets (
    id TEXT PRIMARY KEY,
    provider TEXT NOT NULL,
    external_id TEXT NOT NULL,
    original_source TEXT NOT NULL,
    owner_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    title TEXT,
    description TEXT,
    alt_text TEXT,
    description_language TEXT,
    thumbnail_url TEXT NOT NULL,
    preview_url TEXT NOT NULL,
    original_url TEXT NOT NULL,
    source_page_url TEXT NOT NULL,
    width INTEGER,
    height INTEGER,
    aspect_ratio REAL,
    format TEXT,
    mime_type TEXT,
    file_size INTEGER,
    author_id TEXT,
    license_code TEXT NOT NULL,
    license_url TEXT,
    source_hash TEXT,
    maturity TEXT NOT NULL DEFAULT 'safe',
    publication_status TEXT NOT NULL DEFAULT 'published',
    published_at TEXT,
    fetched_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (provider, external_id)
);

CREATE INDEX IF NOT EXISTS idx_assets_status_provider ON assets(publication_status, provider);
CREATE INDEX IF NOT EXISTS idx_assets_owner ON assets(owner_user_id);

CREATE TABLE IF NOT EXISTS native_photos (
    asset_id TEXT PRIMARY KEY REFERENCES assets(id) ON DELETE CASCADE,
    tags_text TEXT NOT NULL DEFAULT '',
    camera_model TEXT,
    lens_model TEXT,
    location_general TEXT,
    palette_json TEXT,
    rejection_reason TEXT
);

CREATE VIRTUAL TABLE IF NOT EXISTS native_assets_fts USING fts5(
    asset_id UNINDEXED,
    title,
    description,
    tags_text,
    tokenize = 'unicode61'
);

CREATE TABLE IF NOT EXISTS media_objects (
    id TEXT PRIMARY KEY,
    asset_id TEXT REFERENCES assets(id) ON DELETE CASCADE,
    owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    variant TEXT NOT NULL,
    storage_key TEXT NOT NULL UNIQUE,
    mime_type TEXT NOT NULL,
    byte_size INTEGER NOT NULL,
    sha256 TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS system_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    details_json TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- +goose Down
DROP TABLE IF EXISTS audit_logs;
DROP TABLE IF EXISTS system_settings;
DROP TABLE IF EXISTS media_objects;
DROP TABLE IF EXISTS native_assets_fts;
DROP TABLE IF EXISTS native_photos;
DROP TABLE IF EXISTS assets;
DROP TABLE IF EXISTS category_translations;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS providers;
DROP TABLE IF EXISTS sessions;
DROP TABLE IF EXISTS user_settings;
DROP TABLE IF EXISTS users;
