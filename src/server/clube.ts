import { db, type Linha } from '../lib/db';
import { utcParaLocal } from '../lib/datas';
import type { ClubRoom, Meeting } from '../lib/tipos';
import { limitar, type Usuario } from './conta';
import { Erro, inteiro, texto, type Dados } from './http';

/** Sala do clube: encontros e conversa. Só entra quem é membro ou quem lidera a igreja do clube. */

const ID = { min: 1, max: Number.MAX_SAFE_INTEGER };
export const lerJson = (valor: unknown): any => {
  if (typeof valor !== 'string') return valor ?? null;
  try {
    return JSON.parse(valor);
  } catch {
    return valor;
  }
};
export const urlDaFoto = (id: number, versao: number | null) => (versao ? `/api/foto/${id}?v=${versao}` : null);
export const encontro = (e: Linha): Meeting => ({ id: String(e.id), title: e.title, start: utcParaLocal(e.starts_at), place: e.location ?? '', url: e.meeting_url ?? '', notes: e.notes ?? '' });

export const lidera = (u: Usuario, igreja: number | null) => u.papel === 'master' || (u.papel === 'moderador' && igreja !== null && Boolean(u.regiao?.includes(igreja)));

async function acesso(u: Usuario, clube: number) {
  const c = await db.uma("SELECT c.*, m.id AS membro FROM clubs c LEFT JOIN club_members m ON m.club_id = c.id AND m.user_id = ? AND m.status = 'active' WHERE c.id = ? AND c.tenant_id = ? AND c.status <> 'archived'", [u.id, clube, u.tenant]);
  const lider = Boolean(c) && lidera(u, c!.church_id);
  if (!c || (!c.membro && !lider)) throw new Erro('Clube não encontrado.', 404);
  return { c, lider };
}

export async function salaDoClube(u: Usuario, clube: number): Promise<ClubRoom> {
  const { c, lider } = await acesso(u, clube);
  const autor = 'u.id AS autor, u.name, u.avatar_crop, UNIX_TIMESTAMP(p.updated_at) AS foto';
  const [encontros, posts] = await Promise.all([
    db.linhas('SELECT * FROM club_meetings WHERE club_id = ? AND starts_at > UTC_TIMESTAMP() - INTERVAL 3 HOUR ORDER BY starts_at LIMIT 20', [c.id]),
    db.linhas(`SELECT m.id, m.body, m.is_pinned, m.created_at, ${autor} FROM club_posts m JOIN users u ON u.id = m.author_id LEFT JOIN user_photos p ON p.user_id = u.id WHERE m.club_id = ? ORDER BY m.is_pinned DESC, m.id DESC LIMIT 60`, [c.id]),
  ]);
  const comentarios = posts.length ? await db.linhas(`SELECT m.id, m.post_id, m.body, m.created_at, ${autor} FROM club_post_comments m JOIN users u ON u.id = m.author_id LEFT JOIN user_photos p ON p.user_id = u.id WHERE m.post_id IN (?) ORDER BY m.id`, [posts.map((p) => p.id)]) : [];
  const fala = (m: Linha) => ({ id: String(m.id), author: { name: m.name, photo: c.membro || m.autor === u.id ? urlDaFoto(m.autor, m.foto) : null, crop: lerJson(m.avatar_crop) }, text: m.body, at: `${m.created_at.replace(' ', 'T')}Z`, canDelete: lider || m.autor === u.id });
  return {
    id: String(c.id), leader: lider, member: Boolean(c.membro), meetings: encontros.map(encontro),
    posts: posts.map((p) => ({ ...fala(p), pinned: Boolean(p.is_pinned), comments: comentarios.filter((x) => x.post_id === p.id).map(fala) })),
  };
}

export const acoesDoClube: Record<string, (dados: Dados, u: Usuario) => Promise<unknown>> = {
  async postCriar(dados, u) {
    const { c } = await acesso(u, inteiro(dados, 'clube', 'Clube', ID));
    limitar(`post:${u.id}`, 40);
    await db.gravar('INSERT INTO club_posts (tenant_id, club_id, author_id, body) VALUES (?, ?, ?, ?)', [u.tenant, c.id, u.id, texto(dados, 'texto', 'Mensagem', { max: 2000 })]);
  },

  async comentarioCriar(dados, u) {
    const post = await db.uma('SELECT id, club_id FROM club_posts WHERE id = ? AND tenant_id = ?', [inteiro(dados, 'post', 'Conversa', ID), u.tenant]);
    if (!post) throw new Erro('Esta conversa foi apagada.', 404);
    await acesso(u, post.club_id);
    limitar(`post:${u.id}`, 40);
    await db.gravar('INSERT INTO club_post_comments (tenant_id, post_id, author_id, body) VALUES (?, ?, ?, ?)', [u.tenant, post.id, u.id, texto(dados, 'texto', 'Resposta', { max: 2000 })]);
  },

  /** Apaga a própria fala; a liderança do clube apaga qualquer uma. */
  async falaApagar(dados, u) {
    const resposta = dados.tipo === 'comentario';
    const alvo = inteiro(dados, 'id', 'Mensagem', ID);
    const fala = await db.uma(resposta ? 'SELECT m.id, m.author_id, p.club_id FROM club_post_comments m JOIN club_posts p ON p.id = m.post_id WHERE m.id = ? AND m.tenant_id = ?' : 'SELECT id, author_id, club_id FROM club_posts WHERE id = ? AND tenant_id = ?', [alvo, u.tenant]);
    if (!fala) return;
    const { lider } = await acesso(u, fala.club_id);
    if (!lider && fala.author_id !== u.id) throw new Erro('Você só pode apagar o que escreveu.', 403);
    await db.gravar(`DELETE FROM ${resposta ? 'club_post_comments' : 'club_posts'} WHERE id = ?`, [alvo]);
  },

  async postFixar(dados, u) {
    const post = await db.uma('SELECT id, club_id FROM club_posts WHERE id = ? AND tenant_id = ?', [inteiro(dados, 'post', 'Conversa', ID), u.tenant]);
    if (!post) throw new Erro('Esta conversa foi apagada.', 404);
    const { lider } = await acesso(u, post.club_id);
    if (!lider) throw new Erro('Só a liderança fixa conversas.', 403);
    await db.gravar('UPDATE club_posts SET is_pinned = ? WHERE id = ?', [dados.fixar === false ? 0 : 1, post.id]);
  },

  async clubeSair(dados, u) {
    await db.gravar("DELETE FROM club_members WHERE club_id = ? AND user_id = ? AND status = 'active'", [inteiro(dados, 'clube', 'Clube', ID), u.id]);
  },
};
