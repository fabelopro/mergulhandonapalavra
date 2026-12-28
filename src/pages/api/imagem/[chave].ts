import { db } from '../../../lib/db';
import { exigirUsuario } from '../../../server/conta';
import { Erro, rota } from '../../../server/http';

export const prerender = false;

/** Capas e banners. A chave é sorteada e muda a cada troca, então o cache pode ser longo. */
export const GET = rota(async ({ cookies, params }) => {
  const u = await exigirUsuario(cookies);
  const imagem = /^[0-9a-f]{32}$/.test(params.chave ?? '') ? await db.uma('SELECT data FROM media WHERE media_key = ? AND tenant_id = ?', [params.chave!, u.tenant]) : undefined;
  if (!imagem) throw new Erro('Imagem não encontrada.', 404);
  return new Response(new Uint8Array(imagem.data), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
});
