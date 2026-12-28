import { salaDoClube } from '../../server/clube';
import { exigirUsuario } from '../../server/conta';
import { rota } from '../../server/http';

export const prerender = false;

/** ?id= encontros e conversa de um clube. */
export const GET = rota(async ({ cookies, url }) => salaDoClube(await exigirUsuario(cookies), Number(url.searchParams.get('id')) || 0));
