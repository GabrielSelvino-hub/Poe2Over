CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Usuários (identidade instantânea sem senha v1 + coluna discord_id pronta para futuro OAuth)
CREATE TABLE IF NOT EXISTS users (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name      TEXT NOT NULL CHECK (char_length(display_name) BETWEEN 2 AND 32),
  poe_account       TEXT NOT NULL DEFAULT '',
  token_hash        TEXT NOT NULL UNIQUE,
  recovery_hash     TEXT NOT NULL,
  share_code        CHAR(4) NOT NULL UNIQUE,
  share_enabled     BOOLEAN NOT NULL DEFAULT TRUE,
  discord_id        TEXT UNIQUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS dev BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Clãs & Códigos de Convite (4 caracteres alfanuméricos)
CREATE TABLE IF NOT EXISTS clans (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name              TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 48),
  tag               TEXT NOT NULL CHECK (char_length(tag) BETWEEN 1 AND 8),
  description       TEXT NOT NULL DEFAULT '',
  ggg_guild_name    TEXT NOT NULL DEFAULT '',
  ggg_guild_tag     TEXT NOT NULL DEFAULT '',
  ggg_guild_url     TEXT NOT NULL DEFAULT '',
  owner_id          UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Additive (safe to re-run): owner option to show an active clan invite code to members. Default hidden, also for old clans.
ALTER TABLE clans ADD COLUMN IF NOT EXISTS invite_visible_to_members BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS clan_members (
  clan_id           UUID NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role              TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'officer', 'member')),
  joined_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (clan_id, user_id)
);

CREATE TABLE IF NOT EXISTS clan_invites (
  code              CHAR(4) PRIMARY KEY,
  clan_id           UUID NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
  created_by        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  max_uses          INTEGER,
  uses_count        INTEGER NOT NULL DEFAULT 0,
  expires_at        TIMESTAMPTZ,
  revoked           BOOLEAN NOT NULL DEFAULT FALSE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Personagens, Gear, Sessões, Mapas e Gold
CREATE TABLE IF NOT EXISTS characters (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name              TEXT NOT NULL,
  class_name        TEXT NOT NULL DEFAULT '',
  level             INTEGER NOT NULL DEFAULT 1,
  league            TEXT NOT NULL DEFAULT 'Standard',
  played_secs_total INTEGER NOT NULL DEFAULT 0,
  played_secs_cmd   INTEGER,
  deaths_total      INTEGER NOT NULL DEFAULT 0,
  deaths_cmd        INTEGER,
  current_gold      BIGINT NOT NULL DEFAULT 0,
  max_gold          BIGINT NOT NULL DEFAULT 0,
  currency          JSONB NOT NULL DEFAULT '{}'::jsonb,
  weapon_dps        NUMERIC(12,2) NOT NULL DEFAULT 0,
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, name, league)
);
CREATE INDEX IF NOT EXISTS idx_chars_user_updated ON characters(user_id, updated_at DESC);
-- Databases created before the currency column.
ALTER TABLE characters ADD COLUMN IF NOT EXISTS currency JSONB NOT NULL DEFAULT '{}'::jsonb;
-- Additive: stable client-side character profile id (rename-safe). NULL for rows created before profiles existed.
ALTER TABLE characters ADD COLUMN IF NOT EXISTS profile_id UUID;
CREATE UNIQUE INDEX IF NOT EXISTS idx_chars_user_profile ON characters(user_id, profile_id) WHERE profile_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS gear_snapshots (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  character_id      UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  slots             JSONB NOT NULL DEFAULT '{}'::jsonb,
  summary           JSONB NOT NULL DEFAULT '{}'::jsonb,
  captured_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_gear_char_date ON gear_snapshots(character_id, captured_at DESC);

CREATE TABLE IF NOT EXISTS play_sessions (
  id                UUID PRIMARY KEY,
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  character_id      UUID REFERENCES characters(id) ON DELETE SET NULL,
  league            TEXT NOT NULL DEFAULT 'Standard',
  started_at        TIMESTAMPTZ NOT NULL,
  ended_at          TIMESTAMPTZ NOT NULL,
  active_secs       INTEGER NOT NULL CHECK (active_secs >= 0),
  maps_count        INTEGER NOT NULL DEFAULT 0,
  deaths_count      INTEGER NOT NULL DEFAULT 0,
  gold_peak         BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_sessions_user_date ON play_sessions(user_id, started_at DESC);

CREATE TABLE IF NOT EXISTS map_runs (
  id                UUID PRIMARY KEY,
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  character_id      UUID REFERENCES characters(id) ON DELETE SET NULL,
  league            TEXT NOT NULL DEFAULT 'Standard',
  map_id            TEXT NOT NULL,
  area_level        INTEGER NOT NULL DEFAULT 0,
  duration_secs     INTEGER NOT NULL CHECK (duration_secs >= 0),
  deaths            INTEGER NOT NULL DEFAULT 0,
  started_at        TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_maps_user_league ON map_runs(user_id, league, started_at DESC);

CREATE TABLE IF NOT EXISTS gold_records (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  character_id      UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  gold_amount       BIGINT NOT NULL CHECK (gold_amount >= 0),
  recorded_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Baú da Guilda Melhorado
CREATE TABLE IF NOT EXISTS guild_stash_items (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clan_id           UUID NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
  league            TEXT NOT NULL DEFAULT 'Standard',
  tab_name          TEXT NOT NULL DEFAULT 'Geral',
  rule              TEXT NOT NULL DEFAULT 'free' CHECK (rule IN ('free', 'leveling', 'loan', 'project')),
  status            TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'reserved', 'taken')),
  item_name         TEXT NOT NULL,
  item_base         TEXT NOT NULL DEFAULT '',
  item_class        TEXT NOT NULL DEFAULT '',
  slot              TEXT NOT NULL DEFAULT 'other',
  rarity            TEXT NOT NULL DEFAULT 'Rare',
  item_level        INTEGER,
  level_req         INTEGER,
  weapon_dps        NUMERIC(12,2),
  est_value_div     NUMERIC(12,3),
  note              TEXT NOT NULL DEFAULT '',
  item_json         JSONB NOT NULL,
  search_text       TEXT NOT NULL DEFAULT '',
  deposited_by      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reserved_by       UUID REFERENCES users(id) ON DELETE SET NULL,
  reserved_until    TIMESTAMPTZ,
  taken_by          UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_stash_clan_league ON guild_stash_items(clan_id, league, status);

CREATE TABLE IF NOT EXISTS guild_stash_logs (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clan_id           UUID NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action            TEXT NOT NULL CHECK (action IN ('deposit', 'reserve', 'unreserve', 'take', 'return', 'remove', 'currency_in', 'currency_out')),
  item_label        TEXT NOT NULL,
  detail            TEXT NOT NULL DEFAULT '',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_stash_logs_clan ON guild_stash_logs(clan_id, created_at DESC);

CREATE TABLE IF NOT EXISTS guild_wishlist (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clan_id           UUID NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  league            TEXT NOT NULL DEFAULT 'Standard',
  title             TEXT NOT NULL CHECK (char_length(title) BETWEEN 2 AND 100),
  category          TEXT NOT NULL DEFAULT 'gear',
  details           TEXT NOT NULL DEFAULT '',
  fulfilled         BOOLEAN NOT NULL DEFAULT FALSE,
  fulfilled_by      UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS guild_currencies (
  clan_id           UUID NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
  league            TEXT NOT NULL DEFAULT 'Standard',
  currency_id       TEXT NOT NULL,
  quantity          NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  updated_by        UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (clan_id, league, currency_id)
);

-- 5. Sistema de Empréstimos do Clã
CREATE TABLE IF NOT EXISTS clan_loans (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clan_id           UUID NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
  league            TEXT NOT NULL DEFAULT 'Standard',
  lender_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  borrower_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_by        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind              TEXT NOT NULL CHECK (kind IN ('currency', 'item')),
  currency_id       TEXT,
  amount_total      NUMERIC(14,2),
  amount_paid       NUMERIC(14,2) NOT NULL DEFAULT 0,
  ref_rate_div      NUMERIC(12,4),
  item_label        TEXT,
  item_json         JSONB,
  stash_item_id     UUID REFERENCES guild_stash_items(id) ON DELETE SET NULL,
  note              TEXT NOT NULL DEFAULT '',
  due_date          DATE,
  status            TEXT NOT NULL DEFAULT 'pending_confirm'
                    CHECK (status IN ('pending_confirm', 'active', 'paid', 'cancelled')),
  confirmed_at      TIMESTAMPTZ,
  paid_at           TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (lender_id <> borrower_id)
);
CREATE INDEX IF NOT EXISTS idx_loans_clan_status ON clan_loans(clan_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS clan_loan_payments (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id           UUID NOT NULL REFERENCES clan_loans(id) ON DELETE CASCADE,
  recorded_by       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount            NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  note              TEXT NOT NULL DEFAULT '',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Filtros de loot (aditivo, seguro para rodar de novo): biblioteca privada do usuário,
-- revisões imutáveis (com o texto UTF-8) e publicação explícita por clã.
CREATE TABLE IF NOT EXISTS loot_filters (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title             TEXT NOT NULL CHECK (char_length(title) BETWEEN 2 AND 80),
  description       TEXT NOT NULL DEFAULT '',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_loot_filters_owner ON loot_filters(owner_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS loot_filter_revisions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filter_id         UUID NOT NULL REFERENCES loot_filters(id) ON DELETE CASCADE,
  revision          INTEGER NOT NULL CHECK (revision >= 1),
  filter_version    TEXT NOT NULL CHECK (char_length(filter_version) BETWEEN 1 AND 32),
  league            TEXT NOT NULL DEFAULT '',            -- '' = todas as ligas
  patch             TEXT NOT NULL DEFAULT '',
  credits           TEXT NOT NULL DEFAULT '',
  third_party       BOOLEAN NOT NULL DEFAULT FALSE,
  size_bytes        INTEGER NOT NULL CHECK (size_bytes BETWEEN 1 AND 1048576),
  sha256            CHAR(64) NOT NULL,
  content           TEXT NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (filter_id, revision)
);

-- Uma publicação por (clã, filtro). Sair do clã apaga as publicações do membro naquele clã (feito pela API).
CREATE TABLE IF NOT EXISTS loot_filter_publications (
  clan_id           UUID NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
  filter_id         UUID NOT NULL REFERENCES loot_filters(id) ON DELETE CASCADE,
  revision_id       UUID NOT NULL REFERENCES loot_filter_revisions(id) ON DELETE CASCADE,
  published_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (clan_id, filter_id)
);
CREATE INDEX IF NOT EXISTS idx_loot_pub_filter ON loot_filter_publications(filter_id);
