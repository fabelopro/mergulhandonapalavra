import { db } from '../../../lib/db';
import { exigirUsuario } from '../../../server/conta';
import { Erro, rota } from '../../../server/http';

export const prerender = false;

/** Cada pessoa abre só a própria foto. */
export const GET = rota(async ({ cookies, params }) => {
  const usuario = await exigirUsuario(cookies);
  if (Number(params.id) !== usuario.id) throw new Erro('Foto não encontrada.', 404);
  const foto = await db.uma('SELECT mime_type, data FROM user_photos WHERE user_id = ?', [usuario.id]);
  if (!foto) throw new Erro('Foto não encontrada.', 404);
  return new Response(new Uint8Array(foto.data), { headers: { 'Content-Type': foto.mime_type, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' } });
});
