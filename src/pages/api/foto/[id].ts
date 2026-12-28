import { db } from '../../../lib/db';
import { exigirUsuario } from '../../../server/conta';
import { Erro, rota } from '../../../server/http';

export const prerender = false;

/** Abre a própria foto e a de quem está na mesma turma. */
export const GET = rota(async ({ cookies, params }) => {
  const usuario = await exigirUsuario(cookies);
  const foto = await db.uma(
    `SELECT p.mime_type, p.data FROM user_photos p WHERE p.user_id = ? AND p.tenant_id = ? AND (p.user_id = ? OR EXISTS (
       SELECT 1 FROM club_members a JOIN club_members b ON b.club_id = a.club_id AND b.status = 'active' WHERE a.user_id = ? AND a.status = 'active' AND b.user_id = p.user_id))`,
    [Number(params.id) || 0, usuario.tenant, usuario.id, usuario.id],
  );
  if (!foto) throw new Erro('Foto não encontrada.', 404);
  return new Response(new Uint8Array(foto.data), { headers: { 'Content-Type': foto.mime_type, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' } });
});
