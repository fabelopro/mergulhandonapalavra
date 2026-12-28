import { randomBytes } from 'node:crypto';
import { db } from '../lib/db';
import type { Usuario } from './conta';
import { Erro } from './http';

/** Só aceita JPEG de verdade, já reduzido pelo app. */
export function lerJpeg(valor: unknown): Buffer {
  const [, base64] = String(valor ?? '').match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/) ?? [];
  const imagem = Buffer.from(base64 ?? '', 'base64');
  if (imagem.length < 100 || imagem.length > 760_000 || imagem.readUIntBE(0, 3) !== 0xffd8ff) throw new Erro('Foto inválida. Tente outra imagem.');
  return imagem;
}

const ROTA = '/api/imagem/';

export async function apagarImagem(u: Usuario, atual: string | null) {
  if (atual?.startsWith(ROTA)) await db.gravar('DELETE FROM media WHERE media_key = ? AND tenant_id = ?', [atual.slice(ROTA.length), u.tenant]);
}

/** Capa de evento, curso ou banner: imagem nova troca a atual, vazio remove, igual mantém. */
export async function guardarImagem(u: Usuario, valor: unknown, atual: string | null): Promise<string | null> {
  if (valor === undefined || (valor && valor === atual)) return atual;
  let nova: string | null = null;
  if (valor) {
    const dados = lerJpeg(valor);
    const chave = randomBytes(16).toString('hex');
    await db.gravar('INSERT INTO media (media_key, tenant_id, data) VALUES (?, ?, ?)', [chave, u.tenant, dados]);
    nova = ROTA + chave;
  }
  await apagarImagem(u, atual);
  return nova;
}
