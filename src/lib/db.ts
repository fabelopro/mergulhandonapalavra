import mysql from 'mysql2/promise';
import schemaSql from '../../database/schema.sql?raw';
import { BOOKS } from './bible-books';
import { PASSO, PONTOS } from './pontos';
import { DIAS_DO_PLANO, leituraDoDia } from './plano';

/**
 * Conexão com MySQL/MariaDB. Só conecta quando uma rota usa o banco.
 * Na primeira conexão cria as tabelas que faltam (database/schema.sql é
 * idempotente), então basta um banco vazio e a DATABASE_URL no painel.
 */

type Valor = string | number | Buffer | null;
export type Params = (Valor | Valor[])[];
export type Linha = Record<string, any>;

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
/**
 * Aumente a cada mudança no schema.sql. O arquivo inteiro roda de novo: tabela
 * nova entra sozinha; coluna nova em tabela existente exige ALTER em `migrate`.
 */
const SCHEMA_VERSION = 9;

let pool: mysql.Pool | null = null;
let ready: Promise<void> | null = null;

export const isDatabaseConfigured = () => Boolean(process.env.DATABASE_URL);

function getPool(): mysql.Pool {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL não configurada.');
  if (!pool) {
    pool = mysql.createPool({
      uri: url,
      connectionLimit: 10,
      charset: 'utf8mb4_unicode_ci',
      timezone: 'Z',
      dateStrings: true,
      // MySQL 8 exige TLS ou troca de chave. No loopback a chave não sai da máquina.
      ...(LOCAL_HOSTS.has(new URL(url).hostname)
        ? { allowPublicKeyRetrieval: true }
        : { ssl: { rejectUnauthorized: true, minVersion: 'TLSv1.2' } }),
    });
    pool.on('connection', (connection) => {
      connection.query("SET time_zone = '+00:00'");
    });
  }
  return pool;
}

async function migrate(): Promise<void> {
  const connection = await getPool().getConnection();
  try {
    await connection.query("SELECT GET_LOCK('mergulhando_schema', 60)");
    await connection.query('CREATE TABLE IF NOT EXISTS schema_version (version INT NOT NULL PRIMARY KEY, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)');
    const [rows] = await connection.query<mysql.RowDataPacket[]>('SELECT MAX(version) AS version FROM schema_version');
    if ((rows[0]?.version ?? 0) >= SCHEMA_VERSION) return;

    const [old] = await connection.query<mysql.RowDataPacket[]>(
      "SELECT (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'users') AS has_users, (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'tenant_id') AS has_tenant",
    );
    if (old[0].has_users && !old[0].has_tenant) throw new Error('SCHEMA_ANTIGO: use um banco novo e vazio.');

    const statements = schemaSql.replace(/^\s*--.*$/gm, '').split(/;\s*(?:\n|$)/).map((sql) => sql.trim()).filter(Boolean);
    for (const sql of statements) await connection.query(sql);
    const anterior = Number(rows[0]?.version ?? 0);
    const colunaNova = async (tabela: string, coluna: string, tipo: string) => {
      const [tem] = await connection.query<mysql.RowDataPacket[]>('SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?', [tabela, coluna]);
      if (!tem.length) await connection.query(`ALTER TABLE ${tabela} ADD COLUMN ${coluna} ${tipo}`);
    };
    await colunaNova('events', 'kind', "ENUM('imersao','capacitacao','workshop','congresso') NULL COMMENT 'Formato; curso fica em courses' AFTER event_url");
    await colunaNova('users', 'referred_by', "BIGINT UNSIGNED NULL COMMENT 'Quem indicou o app' AFTER church_id");
    await colunaNova('clubs', 'category', "ENUM('celula','negocios','estudo','ministerio') NULL COMMENT 'Define a ilustração da capa' AFTER description");
    if (anterior > 0 && anterior < 6) await connection.query("UPDATE clubs SET category = CASE WHEN name LIKE '%célula%' THEN 'celula' WHEN name LIKE '%negócio%' THEN 'negocios' WHEN name LIKE '%ministério%' OR name LIKE '%lideran%' THEN 'ministerio' ELSE 'estudo' END WHERE category IS NULL");
    await colunaNova('user_books', 'finish_by', "DATE NULL COMMENT 'Até quando a pessoa quer terminar' AFTER finished_at");
    await colunaNova('user_books', 'start_on', "DATE NULL COMMENT 'Na fila com data: quando o plano prevê começar' AFTER finish_by");
    await colunaNova('user_books', 'abandoned_at', "DATETIME NULL COMMENT 'Quando deixou o livro; vazio se retomar' AFTER finish_by");
    if (anterior > 0 && anterior < 8) await connection.query("ALTER TABLE user_books MODIFY COLUMN status ENUM('na_fila','em_jornada','concluido','pausado','abandonado') NOT NULL DEFAULT 'na_fila'");
    await colunaNova('churches', 'social_url', "VARCHAR(500) NULL COMMENT 'Perfil da igreja para compartilhar' AFTER state");
    // Pontos: quem já tinha história recebe pelos valores novos.
    if (anterior > 0 && anterior < 4) {
      await connection.query(`UPDATE points_ledger SET points = CASE WHEN source = 'perfect_week' THEN ${PONTOS.semanaPerfeita} WHEN ref_type = 'share' THEN ${PONTOS.espalhe} ELSE ${PONTOS.missao} END WHERE source = 'perfect_week' OR (source = 'daily_mission' AND ref_type IN ('mission','share'))`);
      await connection.query("INSERT IGNORE INTO points_ledger (tenant_id, user_id, source, points, ref_type, ref_id) SELECT ua.tenant_id, ua.user_id, 'achievement', a.points, a.code, ua.occurrence_key FROM user_achievements ua JOIN achievements a ON a.id = ua.achievement_id WHERE a.code IN ('primeiro-mergulho','sequencia-7','sequencia-30','plano-metade','espalhe','plano-concluido')");
      await connection.query('UPDATE users u SET u.total_points = (SELECT COALESCE(SUM(l.points), 0) FROM points_ledger l WHERE l.user_id = u.id) WHERE EXISTS (SELECT 1 FROM points_ledger l WHERE l.user_id = u.id)');
    }
    // Tabela de pontos nova: tudo o que já foi ganho passa a valer pelos pesos atuais.
    if (anterior > 0 && anterior < 7) {
      await connection.query("DELETE l FROM points_ledger l WHERE l.source = 'achievement' AND l.ref_type = 'curso' AND l.ref_id = 'unica'");
      await connection.query("DELETE ua FROM user_achievements ua JOIN achievements a ON a.id = ua.achievement_id WHERE a.code = 'curso' AND ua.occurrence_key = 'unica'");
      await connection.query(
        `UPDATE points_ledger l LEFT JOIN achievements a ON l.source = 'achievement' AND a.code = l.ref_type SET l.points = CASE WHEN l.source = 'perfect_week' THEN ${PONTOS.semanaPerfeita} WHEN l.source = 'achievement' THEN COALESCE(a.points, l.points)
           WHEN l.ref_type = 'share' THEN ${PONTOS.espalhe} WHEN l.ref_type = 'plan' THEN ${PONTOS.plano} WHEN l.ref_type = 'turma' THEN ${PONTOS.turma} WHEN l.ref_type = 'goal' THEN ${PONTOS.objetivo} WHEN l.ref_type = 'mission' THEN ${PONTOS.missao} ELSE l.points END`,
      );
      await connection.query(`INSERT IGNORE INTO points_ledger (tenant_id, user_id, source, points, ref_type, ref_id) SELECT q.tenant_id, q.id, 'manual', ${PONTOS.indicacao}, 'invite', CAST(n.id AS CHAR) FROM users n JOIN users q ON q.id = n.referred_by AND q.tenant_id = n.tenant_id WHERE n.deleted_at IS NULL`);
      await connection.query('UPDATE users u SET u.total_points = (SELECT COALESCE(SUM(l.points), 0) FROM points_ledger l WHERE l.user_id = u.id) WHERE EXISTS (SELECT 1 FROM points_ledger l WHERE l.user_id = u.id)');
      // Nível acima do que a pontuação nova alcança volta a ser conquistado, com festa e tudo.
      await connection.query(`DELETE ua FROM user_achievements ua JOIN achievements a ON a.id = ua.achievement_id JOIN users u ON u.id = ua.user_id WHERE a.code = 'subiu-de-nivel' AND CAST(SUBSTRING(ua.occurrence_key, 7) AS UNSIGNED) > FLOOR((1 + SQRT(1 + 4 * u.total_points / ${PASSO})) / 2)`);
    }
    // Catálogos que saem do código: livros da Bíblia e plano anual.
    await connection.query(
      "INSERT IGNORE INTO bible_books (version_id, book_order, code, name, testament, chapters) SELECT v.id, x.o, x.c, x.n, x.t, x.k FROM bible_versions v JOIN (" +
        BOOKS.map((_, i) => (i ? 'SELECT ?, ?, ?, ?, ?' : 'SELECT ? AS o, ? AS c, ? AS n, ? AS t, ? AS k')).join(' UNION ALL ') + ") x WHERE v.code = 'LIVRE'",
      BOOKS.flatMap((b, i) => [i + 1, b.id, b.name, i < 39 ? 'old' : 'new', b.chapters]),
    );
    await connection.query('INSERT IGNORE INTO reading_plan_days (day_number, references_json) VALUES ?', [Array.from({ length: DIAS_DO_PLANO }, (_, i) => [i + 1, JSON.stringify(leituraDoDia(i + 1))])]);
    await connection.query('INSERT IGNORE INTO schema_version (version) VALUES (?)', [SCHEMA_VERSION]);
  } finally {
    await connection.query("SELECT RELEASE_LOCK('mergulhando_schema')").catch(() => {});
    connection.release();
  }
}

function ensureReady(): Promise<void> {
  ready ??= migrate().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

export interface Consulta {
  linhas(sql: string, params?: Params): Promise<Linha[]>;
  uma(sql: string, params?: Params): Promise<Linha | undefined>;
  /** Devolve linhas afetadas e o id gerado. */
  gravar(sql: string, params?: Params): Promise<{ afetadas: number; id: number }>;
}

function consultaDe(executor: () => Promise<mysql.Pool | mysql.PoolConnection>): Consulta {
  const linhas: Consulta['linhas'] = async (sql, params = []) => {
    const [rows] = await (await executor()).query<mysql.RowDataPacket[]>(sql, params);
    return rows;
  };
  return {
    linhas,
    uma: async (sql, params) => (await linhas(sql, params))[0],
    gravar: async (sql, params = []) => {
      const [result] = await (await executor()).query<mysql.ResultSetHeader>(sql, params);
      return { afetadas: result.affectedRows, id: result.insertId };
    },
  };
}

export const db: Consulta = consultaDe(async () => {
  await ensureReady();
  return getPool();
});

export async function transacao<T>(trabalho: (tx: Consulta) => Promise<T>): Promise<T> {
  await ensureReady();
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const result = await trabalho(consultaDe(async () => connection));
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
