import type { APIRoute } from 'astro';
import { isDatabaseConfigured, pingDatabase } from '../../lib/db';

export const prerender = false;

/**
 * GET /api/health
 * - 200 { ok: true,  db: "ok" }              -> app e banco respondendo
 * - 200 { ok: true,  db: "not_configured" }  -> app no ar, falta DATABASE_URL
 * - 503 { ok: false, db: "error" }           -> banco configurado, mas não responde
 * Nunca devolve credenciais nem detalhes internos do erro.
 */
export const GET: APIRoute = async () => {
  const base = {
    app: 'mergulhando-na-palavra',
    time: new Date().toISOString(),
  };

  if (!isDatabaseConfigured()) {
    return Response.json({ ...base, ok: true, db: 'not_configured' });
  }

  try {
    await pingDatabase();
    return Response.json({ ...base, ok: true, db: 'ok' });
  } catch {
    return Response.json({ ...base, ok: false, db: 'error' }, { status: 503 });
  }
};
