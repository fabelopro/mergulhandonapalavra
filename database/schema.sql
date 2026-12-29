-- ============================================================================
-- Mergulhando na Palavra — schema MySQL 8 (utf8mb4)
-- ----------------------------------------------------------------------------
-- Como usar: crie o banco no hPanel da Hostinger e importe este arquivo
-- (phpMyAdmin > Importar, ou mysql -u USUARIO -p NOME_DO_BANCO < schema.sql).
-- Este arquivo cria as tabelas e semeia apenas catálogos seguros:
-- versões bíblicas (ARA/NVI/ARC/NAA somente como "em licenciamento",
-- sem nenhum texto dessas traduções) e o catálogo de conquistas.
-- A carga de versículos (31.102) e do léxico Strong (14.197) entra depois,
-- por script de seed em lotes — ver README.md.
--
-- Multi-tenant (decisão do Fabio, 2026-12-28): um sistema, várias igrejas.
-- Todo dado de pessoa/comunidade tem tenant_id, e as chaves estrangeiras são
-- compostas (tenant_id, id): o próprio banco recusa misturar igrejas.
-- Compartilhados, sem tenant_id: Bíblia, Strong, plano anual e conquistas.
-- A conta pertence a uma igreja: o mesmo e-mail pode ter conta em duas.
-- ============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ----------------------------------------------------------------------------
-- Igrejas/movimentos (tenants). O Mergulhando é o tenant 1.
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS tenants (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug            VARCHAR(63)     NOT NULL COMMENT 'Subdomínio: slug.dominio',
  custom_domain   VARCHAR(191)    NULL,
  name            VARCHAR(160)    NOT NULL,
  brand_tokens    JSON            NOT NULL COMMENT 'Cores por função; nada hardcoded na UI',
  logo_url        VARCHAR(500)    NULL,
  mascot_url      VARCHAR(500)    NULL,
  og_image_url    VARCHAR(500)    NULL,
  plan            VARCHAR(40)     NULL,
  status          ENUM('active','suspended','archived') NOT NULL DEFAULT 'active',
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_tenants_slug (slug),
  UNIQUE KEY uq_tenants_domain (custom_domain)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Igrejas locais (unidades por cidade). Categoria dos alunos e região dos
-- moderadores. Não confundir com tenants, que separa clientes do whitelabel.
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS churches (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  name            VARCHAR(120)    NOT NULL,
  city            VARCHAR(120)    NOT NULL,
  state           CHAR(2)         NOT NULL,
  social_url      VARCHAR(500)    NULL COMMENT 'Perfil da igreja para compartilhar',
  is_active       TINYINT(1)      NOT NULL DEFAULT 1,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_churches_place (tenant_id, name, city, state),
  UNIQUE KEY uq_churches_tenant_id (tenant_id, id),
  CONSTRAINT fk_churches_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Usuários e conta
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS users (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  name            VARCHAR(120)    NOT NULL,
  email           VARCHAR(191)    NULL,
  -- Hash forte com salt (Argon2id/bcrypt/scrypt). Nunca texto puro.
  -- NULL enquanto o usuário só tem cadastro mínimo (nome + contato).
  password_hash   VARCHAR(255)    NULL,
  phone           VARCHAR(32)     NULL,
  -- Foto de perfil: caminho/URL da imagem que aparece DENTRO do escafandro.
  -- O escafandro é moldura fixa do design kit; só esta foto muda.
  avatar_url      VARCHAR(500)    NULL,
  avatar_crop     JSON            NULL COMMENT 'Enquadramento da foto no vidro: {x, y, zoom}',
  role            ENUM('master','moderador','aluno') NOT NULL DEFAULT 'aluno',
  staff_title     ENUM('lider','secretaria') NULL COMMENT 'Só para moderador',
  church_id       BIGINT UNSIGNED NULL,
  is_active       TINYINT(1)      NOT NULL DEFAULT 1,
  referred_by     BIGINT UNSIGNED NULL COMMENT 'Quem indicou o app',
  consent_at      DATETIME        NULL COMMENT 'Ciência de que a liderança vê o progresso',
  last_seen_at    DATETIME        NULL,
  total_points    INT UNSIGNED    NOT NULL DEFAULT 0 COMMENT 'Cache; fonte da verdade é points_ledger',
  email_verified_at DATETIME      NULL,
  last_login_at   DATETIME        NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at      DATETIME        NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_tenant_email (tenant_id, email),
  UNIQUE KEY uq_users_tenant_id (tenant_id, id),
  KEY idx_users_role (tenant_id, role),
  CONSTRAINT fk_users_church FOREIGN KEY (tenant_id, church_id) REFERENCES churches (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_users_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Região do moderador: uma ou mais igrejas.
CREATE TABLE IF NOT EXISTS moderator_churches (
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  church_id       BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (user_id, church_id),
  CONSTRAINT fk_moderator_churches_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_moderator_churches_church FOREIGN KEY (tenant_id, church_id) REFERENCES churches (tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Foto no banco: sobrevive a novos deploys e entra no backup do MySQL.
CREATE TABLE IF NOT EXISTS user_photos (
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  mime_type       VARCHAR(20)     NOT NULL,
  data            MEDIUMBLOB      NOT NULL,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_user_photos_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Quem mudou o quê na gestão de pessoas.
CREATE TABLE IF NOT EXISTS audit_log (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  actor_id        BIGINT UNSIGNED NULL,
  action          VARCHAR(60)     NOT NULL,
  target_id       BIGINT UNSIGNED NULL,
  detail          VARCHAR(255)    NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_audit_log_time (tenant_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessions (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  -- Guardamos só o hash do token do cookie, nunca o token em si.
  token_hash      CHAR(64)        NOT NULL,
  expires_at      DATETIME        NOT NULL,
  last_seen_at    DATETIME        NULL,
  user_agent      VARCHAR(255)    NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sessions_token_hash (token_hash),
  KEY idx_sessions_user (user_id),
  KEY idx_sessions_expires (expires_at),
  CONSTRAINT fk_sessions_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS password_resets (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  token_hash      CHAR(64)        NOT NULL,
  expires_at      DATETIME        NOT NULL,
  used_at         DATETIME        NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_password_resets_token_hash (token_hash),
  KEY idx_password_resets_user (user_id),
  CONSTRAINT fk_password_resets_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Confirmação de e-mail (cadastro e troca). Sem confirmar, a conta não
-- recupera senha nem reivindica dados importados.
CREATE TABLE IF NOT EXISTS email_verifications (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  email           VARCHAR(191)    NOT NULL COMMENT 'Endereço a confirmar',
  token_hash      CHAR(64)        NOT NULL,
  expires_at      DATETIME        NOT NULL,
  used_at         DATETIME        NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_email_verifications_token (token_hash),
  CONSTRAINT fk_email_verifications_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Mapa id antigo -> id novo: rodar a importação duas vezes não duplica.
CREATE TABLE IF NOT EXISTS import_refs (
  tenant_id       BIGINT UNSIGNED NOT NULL,
  source          VARCHAR(40)     NOT NULL COMMENT 'Ex.: prototipo-muse',
  entity          VARCHAR(40)     NOT NULL COMMENT 'Ex.: book, note, club',
  legacy_key      VARCHAR(120)    NOT NULL,
  new_id          BIGINT UNSIGNED NOT NULL,
  imported_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (tenant_id, source, entity, legacy_key),
  CONSTRAINT fk_import_refs_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_settings (
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  setting_key     VARCHAR(80)     NOT NULL,
  setting_value   JSON            NOT NULL,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, setting_key),
  CONSTRAINT fk_user_settings_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS uploads (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NULL,
  kind            ENUM('avatar','book_cover','club_cover','course_cover','event_cover') NOT NULL,
  storage_path    VARCHAR(500)    NOT NULL COMMENT 'Caminho relativo em UPLOAD_DIR, começando pela pasta do tenant',
  mime_type       VARCHAR(100)    NOT NULL,
  size_bytes      INT UNSIGNED    NOT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_uploads_user (user_id),
  KEY idx_uploads_tenant (tenant_id),
  CONSTRAINT fk_uploads_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_uploads_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Biblioteca pessoal, anotações e leitura
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS user_books (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  isbn13          VARCHAR(13)     NULL,
  title           VARCHAR(255)    NOT NULL,
  author          VARCHAR(180)    NULL,
  cover_url       VARCHAR(500)    NULL COMMENT 'Capa real; sem capa, a UI gera capa tipográfica',
  total_pages     INT UNSIGNED    NULL,
  current_page    INT UNSIGNED    NOT NULL DEFAULT 0,
  status          ENUM('na_fila','em_jornada','concluido','pausado','abandonado') NOT NULL DEFAULT 'na_fila',
  rating          TINYINT UNSIGNED NULL COMMENT '1 a 5, ao concluir',
  started_at      DATETIME        NULL,
  finished_at     DATETIME        NULL,
  finish_by       DATE            NULL COMMENT 'Até quando a pessoa quer terminar',
  start_on        DATE            NULL COMMENT 'Na fila com data: quando o plano prevê começar',
  abandoned_at    DATETIME        NULL COMMENT 'Quando deixou o livro; vazio se retomar',
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_books_user_isbn (user_id, isbn13),
  UNIQUE KEY uq_user_books_owner (user_id, id),
  KEY idx_user_books_user_status (user_id, status),
  CONSTRAINT fk_user_books_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT chk_user_books_page CHECK (total_pages IS NULL OR current_page <= total_pages),
  CONSTRAINT chk_user_books_rating CHECK (rating IS NULL OR rating BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Capa enviada pela pessoa. Fica no banco para sobreviver a novos deploys.
CREATE TABLE IF NOT EXISTS book_covers (
  user_id         BIGINT UNSIGNED NOT NULL,
  user_book_id    BIGINT UNSIGNED NOT NULL,
  data            MEDIUMBLOB      NOT NULL,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_book_id),
  CONSTRAINT fk_book_covers_book FOREIGN KEY (user_id, user_book_id) REFERENCES user_books (user_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS book_notes (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_book_id    BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  page            INT UNSIGNED    NULL,
  body            TEXT            NOT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_book_notes_book (user_book_id, created_at),
  CONSTRAINT fk_book_notes_book FOREIGN KEY (user_id, user_book_id) REFERENCES user_books (user_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_book_notes_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Cada registro nasce da página onde o usuário parou.
CREATE TABLE IF NOT EXISTS reading_logs (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  user_book_id    BIGINT UNSIGNED NOT NULL,
  page_from       INT UNSIGNED    NOT NULL,
  page_to         INT UNSIGNED    NOT NULL COMMENT 'Página onde parou',
  pages_read      INT             NOT NULL DEFAULT 0,
  minutes         INT UNSIGNED    NULL,
  logged_on       DATE            NOT NULL COMMENT 'Dia local do usuário (America/Sao_Paulo)',
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_reading_logs_user_day (user_id, logged_on),
  KEY idx_reading_logs_book (user_book_id, created_at),
  CONSTRAINT fk_reading_logs_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_reading_logs_book FOREIGN KEY (user_id, user_book_id) REFERENCES user_books (user_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Meta diária: o usuário escolhe páginas ("10/20") ou minutos ("20 min").
CREATE TABLE IF NOT EXISTS daily_goals (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  goal_type       ENUM('pages','minutes') NOT NULL,
  goal_value      INT UNSIGNED    NOT NULL,
  effective_from  DATE            NOT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_daily_goals_user_from (user_id, effective_from),
  CONSTRAINT fk_daily_goals_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT chk_daily_goals_value CHECK (goal_value > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Missões, pontos e conquistas
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS bible_versions (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code            VARCHAR(20)     NOT NULL COMMENT 'Ex.: LIVRE, ARA, NVI, ARC, NAA',
  name            VARCHAR(120)    NOT NULL,
  language        VARCHAR(10)     NOT NULL DEFAULT 'pt-BR',
  license_status  ENUM('available','licensing') NOT NULL DEFAULT 'licensing',
  is_default      TINYINT(1)      NOT NULL DEFAULT 0,
  copyright_notice VARCHAR(500)   NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_bible_versions_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS daily_missions (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  mission_date    DATE            NOT NULL,
  bible_version_id BIGINT UNSIGNED NULL,
  kind            ENUM('versiculo','anotacao') NOT NULL DEFAULT 'versiculo',
  reference_label VARCHAR(80)     NULL COMMENT 'Ex.: Salmos 119:105',
  book_code       VARCHAR(10)     NULL,
  chapter         INT UNSIGNED    NULL,
  verse_start     INT UNSIGNED    NULL,
  verse_end       INT UNSIGNED    NULL,
  points          INT UNSIGNED    NOT NULL DEFAULT 1,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_daily_missions_date (tenant_id, mission_date),
  UNIQUE KEY uq_daily_missions_tenant_id (tenant_id, id),
  CONSTRAINT fk_daily_missions_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_daily_missions_version FOREIGN KEY (bible_version_id) REFERENCES bible_versions (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mission_completions (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  mission_id      BIGINT UNSIGNED NOT NULL,
  points_awarded  INT UNSIGNED    NOT NULL DEFAULT 1,
  reflection      TEXT            NULL,
  completed_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_mission_completions_user_mission (user_id, mission_id),
  KEY idx_mission_completions_user_time (user_id, completed_at),
  CONSTRAINT fk_mission_completions_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_mission_completions_mission FOREIGN KEY (tenant_id, mission_id) REFERENCES daily_missions (tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Livro-caixa de pontos: missão +1, semana perfeita 10, conquistas, ajustes.
-- Nível é derivado: a cada 50 pontos. ref_id já traz a ocorrência (2026-W52),
-- então a mesma semana não credita duas vezes e a seguinte credita normalmente.
-- ref_* são obrigatórios: com NULL, a chave única deixaria passar duplicata.
CREATE TABLE IF NOT EXISTS points_ledger (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  source          ENUM('daily_mission','perfect_week','achievement','manual') NOT NULL,
  points          INT             NOT NULL,
  ref_type        VARCHAR(40)     NOT NULL COMMENT 'Ex.: mission, week, achievement',
  ref_id          VARCHAR(80)     NOT NULL COMMENT 'Ex.: id da missão ou 2026-W01',
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_points_ledger_ref (user_id, source, ref_type, ref_id),
  KEY idx_points_ledger_user_time (user_id, created_at),
  CONSTRAINT fk_points_ledger_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS achievements (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code            VARCHAR(60)     NOT NULL,
  name            VARCHAR(120)    NOT NULL,
  description     VARCHAR(255)    NULL,
  icon            VARCHAR(60)     NULL,
  target          INT UNSIGNED    NOT NULL DEFAULT 1,
  points          INT UNSIGNED    NULL COMMENT 'Creditados uma vez por ocorrência',
  is_repeatable   TINYINT(1)      NOT NULL DEFAULT 0,
  sort_order      INT             NOT NULL DEFAULT 0,
  is_active       TINYINT(1)      NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_achievements_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_achievements (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  achievement_id  BIGINT UNSIGNED NOT NULL,
  occurrence_key  VARCHAR(40)     NOT NULL DEFAULT 'unica' COMMENT 'Ex.: 2026-W52, nivel-3, livro-12, 2026-12-28',
  unlocked_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  celebrated_at   DATETIME        NULL COMMENT 'Celebração já exibida; não repete ao reabrir',
  shared_at       DATETIME        NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_achievements (user_id, achievement_id, occurrence_key),
  KEY idx_user_achievements_user_time (user_id, unlocked_at),
  CONSTRAINT fk_user_achievements_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_user_achievements_achievement FOREIGN KEY (achievement_id) REFERENCES achievements (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Clube de leitura (turmas privadas), encontros e posts
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS clubs (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  owner_id        BIGINT UNSIGNED NOT NULL,
  church_id       BIGINT UNSIGNED NULL COMMENT 'NULL = todas as igrejas',
  name            VARCHAR(160)    NOT NULL,
  description     TEXT            NULL,
  category        ENUM('celula','negocios','estudo','ministerio') NULL COMMENT 'Define a ilustração da capa',
  book_title      VARCHAR(255)    NULL,
  book_author     VARCHAR(180)    NULL,
  cover_url       VARCHAR(500)    NULL,
  invite_code     VARCHAR(40)     NOT NULL COMMENT 'Código do link /convite/CODIGO',
  capacity        INT UNSIGNED    NULL COMMENT 'Limite de vagas; ocupação exibida como 1/20',
  cadence         ENUM('semanal','quinzenal','mensal') NULL,
  weekday         TINYINT UNSIGNED NULL COMMENT '0 = domingo ... 6 = sábado',
  format          ENUM('online','presencial','hibrido') NULL,
  is_private      TINYINT(1)      NOT NULL DEFAULT 1,
  status          ENUM('open','full','closed','archived') NOT NULL DEFAULT 'open',
  starts_on       DATE            NULL,
  ends_on         DATE            NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_clubs_invite_code (invite_code),
  UNIQUE KEY uq_clubs_tenant_id (tenant_id, id),
  KEY idx_clubs_owner (owner_id),
  KEY idx_clubs_status (status),
  CONSTRAINT fk_clubs_church FOREIGN KEY (tenant_id, church_id) REFERENCES churches (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_clubs_owner FOREIGN KEY (tenant_id, owner_id) REFERENCES users (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT chk_clubs_capacity CHECK (capacity IS NULL OR capacity > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS club_members (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  club_id         BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  role            ENUM('owner','member') NOT NULL DEFAULT 'member',
  status          ENUM('invited','active','removed') NOT NULL DEFAULT 'active',
  joined_at       DATETIME        NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_club_members (club_id, user_id),
  KEY idx_club_members_user (user_id, status),
  CONSTRAINT fk_club_members_club FOREIGN KEY (tenant_id, club_id) REFERENCES clubs (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_club_members_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS club_meetings (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  club_id         BIGINT UNSIGNED NOT NULL,
  title           VARCHAR(180)    NOT NULL,
  starts_at       DATETIME        NOT NULL,
  ends_at         DATETIME        NULL,
  location        VARCHAR(255)    NULL,
  meeting_url     VARCHAR(500)    NULL,
  notes           TEXT            NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_club_meetings_club_time (club_id, starts_at),
  CONSTRAINT fk_club_meetings_club FOREIGN KEY (tenant_id, club_id) REFERENCES clubs (tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS club_posts (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  club_id         BIGINT UNSIGNED NOT NULL,
  author_id       BIGINT UNSIGNED NOT NULL,
  body            TEXT            NOT NULL,
  is_pinned       TINYINT(1)      NOT NULL DEFAULT 0,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_club_posts_tenant_id (tenant_id, id),
  KEY idx_club_posts_club_time (club_id, created_at),
  CONSTRAINT fk_club_posts_club FOREIGN KEY (tenant_id, club_id) REFERENCES clubs (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_club_posts_author FOREIGN KEY (tenant_id, author_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS club_post_comments (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  post_id         BIGINT UNSIGNED NOT NULL,
  author_id       BIGINT UNSIGNED NOT NULL,
  body            TEXT            NOT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_club_post_comments_post (post_id, created_at),
  CONSTRAINT fk_club_post_comments_post FOREIGN KEY (tenant_id, post_id) REFERENCES club_posts (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_club_post_comments_author FOREIGN KEY (tenant_id, author_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Aprender (dentro do Clube): cursos, eventos e inscrições
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS courses (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  club_id         BIGINT UNSIGNED NULL COMMENT 'Aprender vive dentro do Clube',
  created_by      BIGINT UNSIGNED NOT NULL,
  church_id       BIGINT UNSIGNED NULL COMMENT 'NULL = todas as igrejas',
  title           VARCHAR(180)    NOT NULL,
  description     TEXT            NULL,
  format          ENUM('online','presencial','hibrido') NULL,
  cover_url       VARCHAR(500)    NULL,
  capacity        INT UNSIGNED    NULL,
  starts_at       DATETIME        NULL,
  ends_at         DATETIME        NULL,
  status          ENUM('draft','open','full','closed','archived') NOT NULL DEFAULT 'draft',
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_courses_tenant_id (tenant_id, id),
  KEY idx_courses_club (club_id),
  KEY idx_courses_status_time (status, starts_at),
  CONSTRAINT fk_courses_church FOREIGN KEY (tenant_id, church_id) REFERENCES churches (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_courses_club FOREIGN KEY (tenant_id, club_id) REFERENCES clubs (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_courses_creator FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS course_lessons (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  course_id       BIGINT UNSIGNED NOT NULL,
  position        INT UNSIGNED    NOT NULL,
  title           VARCHAR(180)    NOT NULL,
  body            TEXT            NULL,
  video_url       VARCHAR(500)    NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_course_lessons_tenant_id (tenant_id, id),
  KEY idx_course_lessons_order (course_id, position),
  CONSTRAINT fk_course_lessons_course FOREIGN KEY (tenant_id, course_id) REFERENCES courses (tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lesson_completions (
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  lesson_id       BIGINT UNSIGNED NOT NULL,
  completed_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, lesson_id),
  CONSTRAINT fk_lesson_completions_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_lesson_completions_lesson FOREIGN KEY (tenant_id, lesson_id) REFERENCES course_lessons (tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS events (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  club_id         BIGINT UNSIGNED NULL,
  created_by      BIGINT UNSIGNED NOT NULL,
  church_id       BIGINT UNSIGNED NULL COMMENT 'NULL = todas as igrejas',
  title           VARCHAR(180)    NOT NULL,
  description     TEXT            NULL,
  cover_url       VARCHAR(500)    NULL,
  location        VARCHAR(255)    NULL,
  event_url       VARCHAR(500)    NULL,
  kind            ENUM('imersao','capacitacao','workshop','congresso') NULL COMMENT 'Formato; curso fica em courses',
  capacity        INT UNSIGNED    NULL,
  starts_at       DATETIME        NOT NULL,
  ends_at         DATETIME        NULL,
  status          ENUM('draft','open','full','closed','archived') NOT NULL DEFAULT 'draft',
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_events_tenant_id (tenant_id, id),
  KEY idx_events_club (club_id),
  KEY idx_events_status_time (status, starts_at),
  CONSTRAINT fk_events_church FOREIGN KEY (tenant_id, church_id) REFERENCES churches (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_events_club FOREIGN KEY (tenant_id, club_id) REFERENCES clubs (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_events_creator FOREIGN KEY (tenant_id, created_by) REFERENCES users (tenant_id, id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS enrollments (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  course_id       BIGINT UNSIGNED NULL,
  event_id        BIGINT UNSIGNED NULL,
  status          ENUM('enrolled','waitlist','cancelled','attended') NOT NULL DEFAULT 'enrolled',
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_enrollments_course (user_id, course_id),
  UNIQUE KEY uq_enrollments_event (user_id, event_id),
  KEY idx_enrollments_course (course_id, status),
  KEY idx_enrollments_event (event_id, status),
  CONSTRAINT fk_enrollments_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_enrollments_course FOREIGN KEY (tenant_id, course_id) REFERENCES courses (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_enrollments_event FOREIGN KEY (tenant_id, event_id) REFERENCES events (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT chk_enrollments_one_target CHECK ((course_id IS NULL) <> (event_id IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Mensagens do master para os usuários, com confirmação de leitura
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS messages (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  author_id       BIGINT UNSIGNED NOT NULL,
  title           VARCHAR(140)    NOT NULL,
  body            TEXT            NOT NULL,
  audience        ENUM('todos','alunos','moderadores') NOT NULL,
  church_id       BIGINT UNSIGNED NULL COMMENT 'NULL = todas as igrejas',
  sent_at         DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_messages_tenant_id (tenant_id, id),
  CONSTRAINT fk_messages_author FOREIGN KEY (tenant_id, author_id) REFERENCES users (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_messages_church FOREIGN KEY (tenant_id, church_id) REFERENCES churches (tenant_id, id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Destinatários gravados no envio: quem entra depois não recebe aviso antigo.
CREATE TABLE IF NOT EXISTS message_recipients (
  tenant_id       BIGINT UNSIGNED NOT NULL,
  message_id      BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  read_at         DATETIME        NULL,
  PRIMARY KEY (message_id, user_id),
  KEY idx_message_recipients_user (user_id, read_at),
  CONSTRAINT fk_message_recipients_message FOREIGN KEY (tenant_id, message_id) REFERENCES messages (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_message_recipients_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Bíblia: livros, versículos, posição, destaques e notas
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS bible_books (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  version_id      BIGINT UNSIGNED NOT NULL,
  book_order      TINYINT UNSIGNED NOT NULL COMMENT '1 a 66',
  code            VARCHAR(10)     NOT NULL COMMENT 'Ex.: GEN, PSA, JHN',
  name            VARCHAR(80)     NOT NULL,
  testament       ENUM('old','new') NOT NULL,
  chapters        INT UNSIGNED    NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_bible_books_version_order (version_id, book_order),
  UNIQUE KEY uq_bible_books_version_code (version_id, code),
  CONSTRAINT fk_bible_books_version FOREIGN KEY (version_id) REFERENCES bible_versions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bible_verses (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  version_id      BIGINT UNSIGNED NOT NULL,
  book_id         BIGINT UNSIGNED NOT NULL,
  chapter         INT UNSIGNED    NOT NULL,
  verse           INT UNSIGNED    NOT NULL,
  text            TEXT            NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_bible_verses_ref (version_id, book_id, chapter, verse),
  KEY idx_bible_verses_chapter (version_id, book_id, chapter),
  FULLTEXT KEY ft_bible_verses_text (text),
  CONSTRAINT fk_bible_verses_version FOREIGN KEY (version_id) REFERENCES bible_versions (id) ON DELETE CASCADE,
  CONSTRAINT fk_bible_verses_book FOREIGN KEY (book_id) REFERENCES bible_books (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A Bíblia abre onde o usuário parou.
CREATE TABLE IF NOT EXISTS bible_positions (
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  version_id      BIGINT UNSIGNED NOT NULL,
  book_id         BIGINT UNSIGNED NOT NULL,
  chapter         INT UNSIGNED    NOT NULL DEFAULT 1,
  verse           INT UNSIGNED    NOT NULL DEFAULT 1,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_bible_positions_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_bible_positions_version FOREIGN KEY (version_id) REFERENCES bible_versions (id) ON DELETE RESTRICT,
  CONSTRAINT fk_bible_positions_book FOREIGN KEY (book_id) REFERENCES bible_books (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bible_highlights (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  version_id      BIGINT UNSIGNED NOT NULL,
  book_id         BIGINT UNSIGNED NOT NULL,
  chapter         INT UNSIGNED    NOT NULL,
  verse_start     INT UNSIGNED    NOT NULL,
  verse_end       INT UNSIGNED    NOT NULL,
  color_token     VARCHAR(30)     NOT NULL DEFAULT 'water' COMMENT 'Token do design kit; dourado é só de missão/conquista',
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_bible_highlights_user_ref (user_id, book_id, chapter),
  CONSTRAINT fk_bible_highlights_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_bible_highlights_version FOREIGN KEY (version_id) REFERENCES bible_versions (id) ON DELETE CASCADE,
  CONSTRAINT fk_bible_highlights_book FOREIGN KEY (book_id) REFERENCES bible_books (id) ON DELETE CASCADE,
  CONSTRAINT chk_bible_highlights_range CHECK (verse_end >= verse_start)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bible_notes (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  version_id      BIGINT UNSIGNED NULL,
  book_id         BIGINT UNSIGNED NOT NULL,
  chapter         INT UNSIGNED    NOT NULL,
  verse_start     INT UNSIGNED    NULL,
  verse_end       INT UNSIGNED    NULL,
  body            TEXT            NOT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_bible_notes_user_ref (user_id, book_id, chapter),
  CONSTRAINT fk_bible_notes_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_bible_notes_version FOREIGN KEY (version_id) REFERENCES bible_versions (id) ON DELETE SET NULL,
  CONSTRAINT fk_bible_notes_book FOREIGN KEY (book_id) REFERENCES bible_books (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Léxico Strong e ocorrências (estudo palavra a palavra)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS strong_lexicon (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  strong_id       VARCHAR(10)     NOT NULL COMMENT 'Ex.: H7225, G3056',
  language        ENUM('hebrew','greek') NOT NULL,
  lemma           VARCHAR(120)    NOT NULL,
  transliteration VARCHAR(120)    NULL,
  pronunciation   VARCHAR(120)    NULL,
  definition      TEXT            NULL,
  derivation      TEXT            NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_strong_lexicon_id (strong_id),
  KEY idx_strong_lexicon_language (language)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bible_word_occurrences (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  verse_id        BIGINT UNSIGNED NOT NULL,
  position        INT UNSIGNED    NOT NULL,
  surface         VARCHAR(120)    NOT NULL,
  strong_id       VARCHAR(10)     NULL,
  morphology      VARCHAR(80)     NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_bible_word_occurrences (verse_id, position),
  KEY idx_bible_word_occurrences_strong (strong_id),
  CONSTRAINT fk_bible_word_occurrences_verse FOREIGN KEY (verse_id) REFERENCES bible_verses (id) ON DELETE CASCADE,
  CONSTRAINT fk_bible_word_occurrences_strong FOREIGN KEY (strong_id) REFERENCES strong_lexicon (strong_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Plano anual de leitura (vive em Missões)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS reading_plan_days (
  day_number      SMALLINT UNSIGNED NOT NULL COMMENT '1 a 365',
  title           VARCHAR(160)    NULL,
  references_json JSON            NOT NULL COMMENT 'Ex.: [{"book":"GEN","from":1,"to":3}]',
  PRIMARY KEY (day_number),
  CONSTRAINT chk_reading_plan_days_range CHECK (day_number BETWEEN 1 AND 365)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_plan_checks (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  plan_year       SMALLINT UNSIGNED NOT NULL,
  day_number      SMALLINT UNSIGNED NOT NULL,
  checked_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_plan_checks (user_id, plan_year, day_number),
  KEY idx_user_plan_checks_user_year (user_id, plan_year),
  CONSTRAINT fk_user_plan_checks_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_user_plan_checks_day FOREIGN KEY (day_number) REFERENCES reading_plan_days (day_number) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Missão "Espalhe a Palavra": versículos compartilhados. O ponto é um por dia.
CREATE TABLE IF NOT EXISTS verse_shares (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  shared_on       DATE            NOT NULL COMMENT 'Dia local (America/Sao_Paulo)',
  book_code       VARCHAR(10)     NOT NULL,
  chapter         INT UNSIGNED    NOT NULL,
  verse           INT UNSIGNED    NOT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_verse_shares (user_id, shared_on, book_code, chapter, verse),
  CONSTRAINT fk_verse_shares_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Lembrete diário (notificação no aparelho)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS app_secrets (
  secret_key      VARCHAR(60)     NOT NULL COMMENT 'Ex.: vapid. Gerado pelo próprio app',
  secret_value    TEXT            NOT NULL,
  PRIMARY KEY (secret_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  endpoint_hash   CHAR(64)        NOT NULL,
  subscription    TEXT            NOT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_push_subscriptions_endpoint (endpoint_hash),
  KEY idx_push_subscriptions_user (user_id),
  CONSTRAINT fk_push_subscriptions_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reminders_sent (
  user_id         BIGINT UNSIGNED NOT NULL,
  sent_on         DATE            NOT NULL,
  PRIMARY KEY (user_id, sent_on),
  CONSTRAINT fk_reminders_sent_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Início do app: banners, lojinha e imagens
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS media (
  media_key       CHAR(32)        NOT NULL COMMENT 'Sorteada; troca a cada imagem nova',
  tenant_id       BIGINT UNSIGNED NOT NULL,
  data            MEDIUMBLOB      NOT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (media_key),
  CONSTRAINT fk_media_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS banners (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  church_id       BIGINT UNSIGNED NULL COMMENT 'NULL = todas as igrejas',
  title           VARCHAR(180)    NOT NULL COMMENT 'Lido por leitores de tela',
  image_url       VARCHAR(500)    NOT NULL,
  target_kind     ENUM('nenhum','evento','curso','loja','link') NOT NULL DEFAULT 'nenhum',
  target_ref      VARCHAR(500)    NULL COMMENT 'Id do evento ou curso, ou endereço',
  starts_on       DATE            NULL,
  ends_on         DATE            NULL,
  sort_order      INT             NOT NULL DEFAULT 0,
  is_active       TINYINT(1)      NOT NULL DEFAULT 1,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_banners_order (tenant_id, is_active, sort_order),
  CONSTRAINT fk_banners_church FOREIGN KEY (tenant_id, church_id) REFERENCES churches (tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS app_settings (
  tenant_id       BIGINT UNSIGNED NOT NULL,
  setting_key     VARCHAR(60)     NOT NULL COMMENT 'Ex.: loja',
  setting_value   VARCHAR(1000)   NOT NULL,
  PRIMARY KEY (tenant_id, setting_key),
  CONSTRAINT fk_app_settings_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Objetivos da pessoa e indicação do app
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS goals (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  title           VARCHAR(180)    NOT NULL,
  started_on      DATE            NOT NULL,
  due_on          DATE            NOT NULL,
  done_at         DATETIME        NULL,
  celebrated_at   DATETIME        NULL,
  PRIMARY KEY (id),
  KEY idx_goals_user (user_id, done_at),
  CONSTRAINT fk_goals_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS goal_targets (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  goal_id         BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  kind            ENUM('livros','biblia','livre') NOT NULL,
  amount          INT UNSIGNED    NOT NULL DEFAULT 1 COMMENT 'Livros no total, ou dias por semana na Bíblia',
  label           VARCHAR(180)    NULL COMMENT 'Só na meta livre',
  done_at         DATETIME        NULL COMMENT 'Só na meta livre',
  PRIMARY KEY (id),
  KEY idx_goal_targets_user (user_id),
  CONSTRAINT fk_goal_targets_goal FOREIGN KEY (goal_id) REFERENCES goals (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS goal_books (
  goal_id         BIGINT UNSIGNED NOT NULL,
  user_book_id    BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (goal_id, user_book_id),
  CONSTRAINT fk_goal_books_goal FOREIGN KEY (goal_id) REFERENCES goals (id) ON DELETE CASCADE,
  CONSTRAINT fk_goal_books_book FOREIGN KEY (user_book_id) REFERENCES user_books (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS referral_codes (
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  code            VARCHAR(20)     NOT NULL,
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_referral_codes_code (code),
  CONSTRAINT fk_referral_codes_user FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Seed seguro de catálogos (sem texto de tradução em licenciamento)
-- ----------------------------------------------------------------------------

INSERT INTO tenants (id, slug, name, brand_tokens) VALUES
  (1, 'mergulhando', 'Mergulhando na Palavra',
   '{"action":"#1D4ED8","water":"#7FB0FF","abyss":"#071A3A","light":"#E8B84B"}')
ON DUPLICATE KEY UPDATE slug = slug;

INSERT INTO bible_versions (code, name, language, license_status, is_default, copyright_notice) VALUES
  ('LIVRE', 'Bíblia Livre', 'pt-BR', 'available', 1, 'Bíblia Livre (BLIVRE), © 2018 Diego Santos, Mario Sérgio e Marco Teles. CC BY 3.0 BR.'),
  ('ARA',   'Almeida Revista e Atualizada', 'pt-BR', 'licensing', 0, 'Em licenciamento. Não importar texto sem licença.'),
  ('NVI',   'Nova Versão Internacional', 'pt-BR', 'licensing', 0, 'Em licenciamento. Não importar texto sem licença.'),
  ('ARC',   'Almeida Revista e Corrigida', 'pt-BR', 'licensing', 0, 'Em licenciamento. Não importar texto sem licença.'),
  ('NAA',   'Nova Almeida Atualizada', 'pt-BR', 'licensing', 0, 'Em licenciamento. Não importar texto sem licença.')
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  license_status = VALUES(license_status),
  is_default = VALUES(is_default),
  copyright_notice = VALUES(copyright_notice);

-- Regras em src/lib/pontos.ts. Semana perfeita e nível ficam sem pontos aqui: a
-- semana credita pelo points_ledger e subir de nível já é consequência.
INSERT INTO achievements (code, name, description, icon, target, points, is_repeatable, sort_order) VALUES
  ('primeira-sessao', 'Primeira sessão',   'Primeira leitura registrada.',        'book-open',      1,   2, 0, 10),
  ('tres-dias',       'Três dias',         'Leitura registrada em 3 dias.',       'flame',          3,   3, 0, 20),
  ('cem-paginas',     'Cem páginas',       '100 páginas lidas no total.',         'files',          100, 5, 0, 30),
  ('meta-diaria',     'Meta do dia',       'Meta diária cumprida.',               'target',         1,   1, 1, 40),
  ('livro-concluido', 'Livro concluído',   'Um livro terminado, com compilado das anotações.', 'book-check', 1, 20, 1, 50),
  ('biblioteca',      'Biblioteca',        '5 livros na biblioteca.',             'library',        5,   3, 0, 60),
  ('clube',           'Clube',             'Participar de um clube de leitura.',  'users',          1,   5, 0, 70),
  ('discussao',       'Discussão',         'Participar da discussão de um clube.', 'message-circle', 1,  3, 0, 80),
  ('curso',           'Curso',             'Concluir todas as aulas de um curso.', 'graduation-cap', 1,  50, 1, 90),
  ('evento',          'Evento',            'Participar de um evento.',            'calendar',       1,   10, 0, 100),
  ('anotacoes',       'Anotações',         '3 anotações registradas.',            'pencil',         3,   3, 0, 110),
  ('biblia-ano',      'Bíblia no ano',     '7 dias do plano anual de leitura.',   'route',          7,   5, 0, 120),
  ('primeiro-mergulho', 'Primeiro mergulho', 'Primeira missão do dia concluída.', 'waves',          1,   2, 0, 130),
  ('semana-perfeita', 'Semana perfeita',   'Sete dias seguidos de missão.',       'calendar-check', 7,   NULL, 1, 140),
  ('subiu-de-nivel',  'Subiu de nível',    'Novo nível alcançado.',               'arrow-up',       1,   NULL, 1, 150),
  ('sequencia-7',     '7 dias',            'Sequência de 7 dias.',                'flame',          7,   5, 0, 160),
  ('sequencia-30',    '30 dias',           'Sequência de 30 dias.',               'flame',          30,  15, 0, 170),
  ('plano-metade',    'Metade do plano',   'Metade do plano anual de leitura.',   'route',          183, 25, 0, 180),
  ('espalhe',         'Espalhe a Palavra', 'Versículos compartilhados em 7 dias.', 'send',         7,   5, 0, 185),
  ('dez-dias-biblia', 'Dez dias na Bíblia', 'Dez dias de leitura no plano anual.', 'route',       1,   5, 1, 121),
  ('livro-biblia',    'Livro da Bíblia',   'Um livro inteiro lido dentro do plano: 1 ponto por capítulo.', 'book-check', 1, NULL, 1, 122),
  ('plano-concluido', 'Plano concluído',   'Plano anual de leitura concluído.',   'flag',           365, 100, 1, 190)
ON DUPLICATE KEY UPDATE
  name = VALUES(name), description = VALUES(description), icon = VALUES(icon),
  target = VALUES(target), points = VALUES(points),
  is_repeatable = VALUES(is_repeatable), sort_order = VALUES(sort_order);
