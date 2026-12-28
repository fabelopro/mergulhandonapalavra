import mysql from 'mysql2/promise';
import { drizzle, type MySql2Database } from 'drizzle-orm/mysql2';

/**
 * Pool MySQL preguiçoso: só conecta quando alguma rota realmente usa o banco.
 * Assim o build e as páginas públicas funcionam mesmo sem DATABASE_URL,
 * e /api/health consegue reportar "banco não configurado" sem derrubar a app.
 *
 * A string de conexão vem de DATABASE_URL (ver .env.example).
 * Na Hostinger, o assistente de banco do hPanel preenche essa variável.
 */

let pool: mysql.Pool | null = null;
let dbInstance: MySql2Database | null = null;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export function getPool(): mysql.Pool {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL não configurada. Veja .env.example.');
  }
  if (!pool) {
    pool = mysql.createPool({
      uri: process.env.DATABASE_URL,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      charset: 'utf8mb4',
      timezone: 'Z',
    });
  }
  return pool;
}

/** Instância Drizzle sobre o mesmo pool, para as rotas /api futuras. */
export function getDb(): MySql2Database {
  if (!dbInstance) {
    dbInstance = drizzle(getPool());
  }
  return dbInstance;
}

/** Teste simples de conexão, usado por /api/health. */
export async function pingDatabase(): Promise<boolean> {
  const connection = await getPool().getConnection();
  try {
    await connection.ping();
    return true;
  } finally {
    connection.release();
  }
}
