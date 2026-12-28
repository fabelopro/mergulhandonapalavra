import { db } from '../../../lib/db';
import { exigirUsuario } from '../../../server/conta';
import { Erro, rota } from '../../../server/http';

export const prerender = false;

/** Capa do livro, só para o dono da biblioteca. */
export const GET = rota(async ({ cookies, params }) => {
  const usuario = await exigirUsuario(cookies);
  const capa = await db.uma('SELECT data FROM book_covers WHERE user_book_id = ? AND user_id = ?', [Number(params.id) || 0, usuario.id]);
  if (!capa) throw new Erro('Capa não encontrada.', 404);
  return new Response(new Uint8Array(capa.data), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' } });
});
