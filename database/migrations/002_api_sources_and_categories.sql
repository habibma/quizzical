
-- =========================================
-- 002: API Sources and Categories
-- =========================================

CREATE TABLE IF NOT EXISTS api_sources (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    provider TEXT NOT NULL DEFAULT '',
    base_url TEXT NOT NULL,
    version TEXT NOT NULL DEFAULT '',
    authentication TEXT NOT NULL DEFAULT 'none'
        CHECK (authentication IN ('none', 'apiKey', 'bearer')),
    auth_details JSONB NOT NULL DEFAULT '{}'::jsonb,
    endpoints JSONB NOT NULL DEFAULT '[]'::jsonb
        CHECK (jsonb_typeof(endpoints) = 'array'),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    available_to_teachers BOOLEAN NOT NULL DEFAULT TRUE,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE api_sources
    ADD COLUMN IF NOT EXISTS available_to_teachers BOOLEAN NOT NULL DEFAULT TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS idx_api_sources_single_default
    ON api_sources (is_default)
    WHERE is_default = TRUE;

CREATE TABLE IF NOT EXISTS categories (
    id SERIAL PRIMARY KEY,
    api_source_id INTEGER NOT NULL
        REFERENCES api_sources(id) ON DELETE CASCADE,
    external_id TEXT NOT NULL,
    name TEXT NOT NULL,
    display_name TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    icon TEXT NOT NULL DEFAULT ' ',
    color TEXT NOT NULL DEFAULT '#6366f1',
    display_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (api_source_id, external_id)
);

ALTER TABLE categories
    ADD COLUMN IF NOT EXISTS is_available BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_categories_active_source
    ON categories (api_source_id, is_active, display_order, id);
