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
-- ============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ----------------------------------------------------------------------------
-- Usuários e conta
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS users (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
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
  role            ENUM('owner','member','guest') NOT NULL DEFAULT 'member',
  total_points    INT UNSIGNED    NOT NULL DEFAULT 0 COMMENT 'Cache; fonte da verdade é points_ledger',
  email_verified_at DATETIME      NULL,
  last_login_at   DATETIME        NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at      DATETIME        NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessions (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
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
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS password_resets (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id         BIGINT UNSIGNED NOT NULL,
  token_hash      CHAR(64)        NOT NULL,
  expires_at      DATETIME        NOT NULL,
  used_at         DATETIME        NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_password_resets_token_hash (token_hash),
  KEY idx_password_resets_user (user_id),
  CONSTRAINT fk_password_resets_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_settings (
  user_id         BIGINT UNSIGNED NOT NULL,
  setting_key     VARCHAR(80)     NOT NULL,
  setting_value   JSON            NOT NULL,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, setting_key),
  CONSTRAINT fk_user_settings_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS uploads (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id         BIGINT UNSIGNED NULL,
  kind            ENUM('avatar','book_cover','club_cover','course_cover','event_cover') NOT NULL,
  storage_path    VARCHAR(500)    NOT NULL COMMENT 'Caminho relativo dentro de UPLOAD_DIR',
  mime_type       VARCHAR(100)    NOT NULL,
  size_bytes      INT UNSIGNED    NOT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_uploads_user (user_id),
  CONSTRAINT fk_uploads_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Biblioteca pessoal, anotações e leitura
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS user_books (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id         BIGINT UNSIGNED NOT NULL,
  isbn13          VARCHAR(13)     NULL,
  title           VARCHAR(255)    NOT NULL,
  author          VARCHAR(180)    NULL,
  cover_url       VARCHAR(500)    NULL COMMENT 'Capa real; sem capa, a UI gera capa tipográfica',
  total_pages     INT UNSIGNED    NULL,
  current_page    INT UNSIGNED    NOT NULL DEFAULT 0,
  status          ENUM('na_fila','em_jornada','concluido','pausado') NOT NULL DEFAULT 'na_fila',
  rating          TINYINT UNSIGNED NULL COMMENT '1 a 5, ao concluir',
  started_at      DATETIME        NULL,
  finished_at     DATETIME        NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_books_user_isbn (user_id, isbn13),
  KEY idx_user_books_user_status (user_id, status),
  CONSTRAINT fk_user_books_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT chk_user_books_page CHECK (total_pages IS NULL OR current_page <= total_pages),
  CONSTRAINT chk_user_books_rating CHECK (rating IS NULL OR rating BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS book_notes (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_book_id    BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  page            INT UNSIGNED    NULL,
  body            TEXT            NOT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_book_notes_book (user_book_id, created_at),
  CONSTRAINT fk_book_notes_book FOREIGN KEY (user_book_id) REFERENCES user_books (id) ON DELETE CASCADE,
  CONSTRAINT fk_book_notes_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Cada registro nasce da página onde o usuário parou.
CREATE TABLE IF NOT EXISTS reading_logs (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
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
  CONSTRAINT fk_reading_logs_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_reading_logs_book FOREIGN KEY (user_book_id) REFERENCES user_books (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Meta diária: o usuário escolhe páginas ("10/20") ou minutos ("20 min").
CREATE TABLE IF NOT EXISTS daily_goals (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id         BIGINT UNSIGNED NOT NULL,
  goal_type       ENUM('pages','minutes') NOT NULL,
  goal_value      INT UNSIGNED    NOT NULL,
  effective_from  DATE            NOT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_daily_goals_user_from (user_id, effective_from),
  CONSTRAINT fk_daily_goals_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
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
  mission_date    DATE            NOT NULL,
  bible_version_id BIGINT UNSIGNED NULL,
  reference_label VARCHAR(80)     NOT NULL COMMENT 'Ex.: Salmos 119:105',
  book_code       VARCHAR(10)     NULL,
  chapter         INT UNSIGNED    NULL,
  verse_start     INT UNSIGNED    NULL,
  verse_end       INT UNSIGNED    NULL,
  points          INT UNSIGNED    NOT NULL DEFAULT 1,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_daily_missions_date (mission_date),
  CONSTRAINT fk_daily_missions_version FOREIGN KEY (bible_version_id) REFERENCES bible_versions (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mission_completions (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id         BIGINT UNSIGNED NOT NULL,
  mission_id      BIGINT UNSIGNED NOT NULL,
  points_awarded  INT UNSIGNED    NOT NULL DEFAULT 1,
  completed_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_mission_completions_user_mission (user_id, mission_id),
  KEY idx_mission_completions_user_time (user_id, completed_at),
  CONSTRAINT fk_mission_completions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_mission_completions_mission FOREIGN KEY (mission_id) REFERENCES daily_missions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Livro-caixa de pontos: missão +1, semana perfeita 10, conquistas, ajustes.
-- Nível é derivado: a cada 50 pontos. A chave única evita crédito duplicado.
CREATE TABLE IF NOT EXISTS points_ledger (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id         BIGINT UNSIGNED NOT NULL,
  source          ENUM('daily_mission','perfect_week','achievement','manual') NOT NULL,
  points          INT             NOT NULL,
  ref_type        VARCHAR(40)     NULL COMMENT 'Ex.: mission, week, achievement',
  ref_id          VARCHAR(80)     NULL COMMENT 'Ex.: id da missão ou 2026-W01',
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_points_ledger_ref (user_id, source, ref_type, ref_id),
  KEY idx_points_ledger_user_time (user_id, created_at),
  CONSTRAINT fk_points_ledger_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS achievements (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code            VARCHAR(60)     NOT NULL,
  name            VARCHAR(120)    NOT NULL,
  description     VARCHAR(255)    NULL,
  icon            VARCHAR(60)     NULL,
  sort_order      INT             NOT NULL DEFAULT 0,
  is_active       TINYINT(1)      NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_achievements_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_achievements (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id         BIGINT UNSIGNED NOT NULL,
  achievement_id  BIGINT UNSIGNED NOT NULL,
  unlocked_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  shared_at       DATETIME        NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_achievements (user_id, achievement_id),
  KEY idx_user_achievements_user_time (user_id, unlocked_at),
  CONSTRAINT fk_user_achievements_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_user_achievements_achievement FOREIGN KEY (achievement_id) REFERENCES achievements (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Clube de leitura (turmas privadas), encontros e posts
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS clubs (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  owner_id        BIGINT UNSIGNED NOT NULL,
  name            VARCHAR(160)    NOT NULL,
  description     TEXT            NULL,
  book_title      VARCHAR(255)    NULL,
  book_author     VARCHAR(180)    NULL,
  cover_url       VARCHAR(500)    NULL,
  invite_code     VARCHAR(40)     NOT NULL COMMENT 'Código do link /convite/CODIGO',
  capacity        INT UNSIGNED    NULL COMMENT 'Limite de vagas; ocupação exibida como 1/20',
  is_private      TINYINT(1)      NOT NULL DEFAULT 1,
  status          ENUM('open','full','closed','archived') NOT NULL DEFAULT 'open',
  starts_on       DATE            NULL,
  ends_on         DATE            NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_clubs_invite_code (invite_code),
  KEY idx_clubs_owner (owner_id),
  KEY idx_clubs_status (status),
  CONSTRAINT fk_clubs_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT chk_clubs_capacity CHECK (capacity IS NULL OR capacity > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS club_members (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  club_id         BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  role            ENUM('owner','member') NOT NULL DEFAULT 'member',
  status          ENUM('invited','active','removed') NOT NULL DEFAULT 'active',
  joined_at       DATETIME        NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_club_members (club_id, user_id),
  KEY idx_club_members_user (user_id, status),
  CONSTRAINT fk_club_members_club FOREIGN KEY (club_id) REFERENCES clubs (id) ON DELETE CASCADE,
  CONSTRAINT fk_club_members_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS club_meetings (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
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
  CONSTRAINT fk_club_meetings_club FOREIGN KEY (club_id) REFERENCES clubs (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS club_posts (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  club_id         BIGINT UNSIGNED NOT NULL,
  author_id       BIGINT UNSIGNED NOT NULL,
  body            TEXT            NOT NULL,
  is_pinned       TINYINT(1)      NOT NULL DEFAULT 0,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_club_posts_club_time (club_id, created_at),
  CONSTRAINT fk_club_posts_club FOREIGN KEY (club_id) REFERENCES clubs (id) ON DELETE CASCADE,
  CONSTRAINT fk_club_posts_author FOREIGN KEY (author_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS club_post_comments (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  post_id         BIGINT UNSIGNED NOT NULL,
  author_id       BIGINT UNSIGNED NOT NULL,
  body            TEXT            NOT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_club_post_comments_post (post_id, created_at),
  CONSTRAINT fk_club_post_comments_post FOREIGN KEY (post_id) REFERENCES club_posts (id) ON DELETE CASCADE,
  CONSTRAINT fk_club_post_comments_author FOREIGN KEY (author_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Aprender (dentro do Clube): cursos, eventos e inscrições
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS courses (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  club_id         BIGINT UNSIGNED NULL COMMENT 'Aprender vive dentro do Clube',
  created_by      BIGINT UNSIGNED NOT NULL,
  title           VARCHAR(180)    NOT NULL,
  description     TEXT            NULL,
  cover_url       VARCHAR(500)    NULL,
  capacity        INT UNSIGNED    NULL,
  starts_at       DATETIME        NULL,
  ends_at         DATETIME        NULL,
  status          ENUM('draft','open','full','closed','archived') NOT NULL DEFAULT 'draft',
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_courses_club (club_id),
  KEY idx_courses_status_time (status, starts_at),
  CONSTRAINT fk_courses_club FOREIGN KEY (club_id) REFERENCES clubs (id) ON DELETE SET NULL,
  CONSTRAINT fk_courses_creator FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS events (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  club_id         BIGINT UNSIGNED NULL,
  created_by      BIGINT UNSIGNED NOT NULL,
  title           VARCHAR(180)    NOT NULL,
  description     TEXT            NULL,
  cover_url       VARCHAR(500)    NULL,
  location        VARCHAR(255)    NULL,
  event_url       VARCHAR(500)    NULL,
  capacity        INT UNSIGNED    NULL,
  starts_at       DATETIME        NOT NULL,
  ends_at         DATETIME        NULL,
  status          ENUM('draft','open','full','closed','archived') NOT NULL DEFAULT 'draft',
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_events_club (club_id),
  KEY idx_events_status_time (status, starts_at),
  CONSTRAINT fk_events_club FOREIGN KEY (club_id) REFERENCES clubs (id) ON DELETE SET NULL,
  CONSTRAINT fk_events_creator FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS enrollments (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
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
  CONSTRAINT fk_enrollments_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_enrollments_course FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE CASCADE,
  CONSTRAINT fk_enrollments_event FOREIGN KEY (event_id) REFERENCES events (id) ON DELETE CASCADE,
  CONSTRAINT chk_enrollments_one_target CHECK ((course_id IS NULL) <> (event_id IS NULL))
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
  user_id         BIGINT UNSIGNED NOT NULL,
  version_id      BIGINT UNSIGNED NOT NULL,
  book_id         BIGINT UNSIGNED NOT NULL,
  chapter         INT UNSIGNED    NOT NULL DEFAULT 1,
  verse           INT UNSIGNED    NOT NULL DEFAULT 1,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_bible_positions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_bible_positions_version FOREIGN KEY (version_id) REFERENCES bible_versions (id) ON DELETE RESTRICT,
  CONSTRAINT fk_bible_positions_book FOREIGN KEY (book_id) REFERENCES bible_books (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bible_highlights (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id         BIGINT UNSIGNED NOT NULL,
  version_id      BIGINT UNSIGNED NOT NULL,
  book_id         BIGINT UNSIGNED NOT NULL,
  chapter         INT UNSIGNED    NOT NULL,
  verse_start     INT UNSIGNED    NOT NULL,
  verse_end       INT UNSIGNED    NOT NULL,
  color_token     VARCHAR(30)     NOT NULL DEFAULT 'gold' COMMENT 'Token do design kit, nunca hex solto',
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_bible_highlights_user_ref (user_id, book_id, chapter),
  CONSTRAINT fk_bible_highlights_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_bible_highlights_version FOREIGN KEY (version_id) REFERENCES bible_versions (id) ON DELETE CASCADE,
  CONSTRAINT fk_bible_highlights_book FOREIGN KEY (book_id) REFERENCES bible_books (id) ON DELETE CASCADE,
  CONSTRAINT chk_bible_highlights_range CHECK (verse_end >= verse_start)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bible_notes (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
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
  CONSTRAINT fk_bible_notes_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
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
  user_id         BIGINT UNSIGNED NOT NULL,
  plan_year       SMALLINT UNSIGNED NOT NULL,
  day_number      SMALLINT UNSIGNED NOT NULL,
  checked_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_plan_checks (user_id, plan_year, day_number),
  KEY idx_user_plan_checks_user_year (user_id, plan_year),
  CONSTRAINT fk_user_plan_checks_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_user_plan_checks_day FOREIGN KEY (day_number) REFERENCES reading_plan_days (day_number) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Seed seguro de catálogos (sem texto de tradução em licenciamento)
-- ----------------------------------------------------------------------------

INSERT INTO bible_versions (code, name, language, license_status, is_default, copyright_notice) VALUES
  ('LIVRE', 'Bíblia Livre', 'pt-BR', 'available', 1, 'Texto de domínio/licença livre; manter aviso da fonte na importação.'),
  ('ARA',   'Almeida Revista e Atualizada', 'pt-BR', 'licensing', 0, 'Em licenciamento. Não importar texto sem licença.'),
  ('NVI',   'Nova Versão Internacional', 'pt-BR', 'licensing', 0, 'Em licenciamento. Não importar texto sem licença.'),
  ('ARC',   'Almeida Revista e Corrigida', 'pt-BR', 'licensing', 0, 'Em licenciamento. Não importar texto sem licença.'),
  ('NAA',   'Nova Almeida Atualizada', 'pt-BR', 'licensing', 0, 'Em licenciamento. Não importar texto sem licença.')
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  license_status = VALUES(license_status),
  is_default = VALUES(is_default),
  copyright_notice = VALUES(copyright_notice);

INSERT INTO achievements (code, name, description, icon, sort_order) VALUES
  ('first_mission',   'Primeiro mergulho', 'Primeira missão do dia concluída.', 'waves', 10),
  ('perfect_week',    'Semana perfeita',   'Sete dias seguidos de missão.', 'calendar-check', 20),
  ('level_up',        'Subiu de nível',    'Novo nível alcançado.', 'arrow-up', 30),
  ('book_finished',   'Livro concluído',   'Um livro terminado e compilado.', 'book-check', 40),
  ('streak_7',        '7 dias',            'Sequência de 7 dias.', 'flame', 50),
  ('streak_30',       '30 dias',           'Sequência de 30 dias.', 'flame', 60),
  ('plan_half',       'Metade do plano',   'Metade do plano anual de leitura.', 'route', 70),
  ('plan_finished',   'Plano concluído',   'Plano anual de leitura concluído.', 'flag', 80)
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  description = VALUES(description),
  icon = VALUES(icon),
  sort_order = VALUES(sort_order);
