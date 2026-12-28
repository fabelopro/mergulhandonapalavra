import mysql from 'mysql2/promise';
import schemaSql from '../../database/schema.sql?raw';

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
const SCHEMA_VERSION = 2;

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
