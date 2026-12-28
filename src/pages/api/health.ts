import type { APIRoute } from 'astro';
import { db, isDatabaseConfigured } from '../../lib/db';
import { responder } from '../../server/http';
import { saudeDosLivros } from '../../server/livros';

export const prerender = false;

/** Saúde do app e do banco, com o próximo passo da configuração. Sem segredos. */
export const GET: APIRoute = async ({ url }) => {
  if (!isDatabaseConfigured()) return responder({ ok: true, db: 'not_configured', falta: ['DATABASE_URL'] });
  try {
    const mestre = await db.uma("SELECT id FROM users WHERE role = 'master' LIMIT 1");
    const falta = mestre ? [] : ['MASTER_EMAIL', 'SETUP_CODE'].filter((nome) => !process.env[nome]);
    return responder({ ok: true, db: 'ok', master: mestre ? 'criado' : 'aguardando /primeiro-acesso', ...(falta.length && { falta }), ...(url.searchParams.has('livros') && { livros: await saudeDosLivros() }) });
  } catch (erro) {
    const { code, message } = erro as { code?: string; message: string };
    console.error('[health]', code ?? '', message);
    return responder({ ok: false, db: 'error', motivo: message.startsWith('SCHEMA_ANTIGO') ? 'banco com estrutura antiga: use um banco vazio' : (code ?? 'desconhecido') }, 503);
  }
};
