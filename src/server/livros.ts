import { db } from '../lib/db';
import { lerIsbn, pareceIsbn } from '../lib/isbn';
import type { FoundBook } from '../lib/tipos';
import { Erro } from './http';

/**
 * Procura livros em bases públicas: BrasilAPI (Câmara Brasileira do Livro) e
 * Open Library, sem chave. O Google Books entra se GOOGLE_BOOKS_KEY existir.
 */

const PRAZO = 7000;
const NAVEGADOR = { 'User-Agent': `MergulhandoNaPalavra/1.0 (${process.env.SITE_URL ?? 'app de leitura'})` };
type Achado = Partial<FoundBook>;

async function json(url: string): Promise<any> {
  const r = await fetch(url, { headers: NAVEGADOR, signal: AbortSignal.timeout(PRAZO) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`);
  return r.json();
}

/** Registros antigos vêm todos em maiúsculas. */
const arrumar = (t?: string | null) => {
  const limpo = (t ?? '').replace(/\s+/g, ' ').trim();
  if (!/\p{L}/u.test(limpo) || limpo !== limpo.toUpperCase() || limpo.length < 5) return limpo;
  const baixo = limpo.toLowerCase();
  return baixo[0].toUpperCase() + baixo.slice(1);
};
const simples = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const capaDaOpenLibrary = (id?: number) => (id ? `https://covers.openlibrary.org/b/id/${id}-L.jpg` : null);
const daGoogle = ({ volumeInfo: v }: any): Achado => ({
  title: arrumar([v.title, v.subtitle].filter(Boolean).join(': ')),
  author: v.authors?.[0] ?? '',
  pages: v.pageCount || null,
  cover: v.imageLinks?.thumbnail?.replace('http:', 'https:').replace('&edge=curl', '') ?? null,
  isbn: v.industryIdentifiers?.find((i: any) => i.type === 'ISBN_13')?.identifier ?? '',
});
/** Direto pelo código, sem chave. A Open Library responde 404 quando não tem; o Google manda uma capa genérica, barrada em `baixarCapa`. */
const capasPorIsbn = (isbn: string) => [`https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`, `https://books.google.com/books/content?vid=ISBN:${isbn}&printsec=frontcover&img=1&zoom=1&fife=w600`];
const google = (q: string, limite: number): Promise<any> => (process.env.GOOGLE_BOOKS_KEY ? json(`https://www.googleapis.com/books/v1/volumes?country=BR&maxResults=${limite}&q=${encodeURIComponent(q)}&key=${process.env.GOOGLE_BOOKS_KEY}`) : Promise.resolve(null));

const guardados = new Map<string, FoundBook>();

async function porIsbn(isbn: string, tenant: number): Promise<FoundBook | null> {
  const pronto = guardados.get(isbn);
  if (pronto) return pronto;
  const [cbl, aberta, livrosGoogle, daqui] = await Promise.allSettled([
    json(`https://brasilapi.com.br/api/isbn/v1/${isbn}`),
    json(`https://openlibrary.org/api/books?format=json&jscmd=data&bibkeys=ISBN:${isbn}`),
    google(`isbn:${isbn}`, 1),
    // Total de páginas que outros leitores já informaram para a mesma edição. Nenhum dado de quem informou sai daqui.
    db.uma('SELECT total_pages AS paginas FROM user_books WHERE tenant_id = ? AND isbn13 = ? AND total_pages > 1 GROUP BY total_pages ORDER BY COUNT(*) DESC LIMIT 1', [tenant, isbn]),
  ]);
  const valor = <T,>(r: PromiseSettledResult<T>) => (r.status === 'fulfilled' ? r.value : null);
  const b = valor(cbl);
  const o = valor(aberta)?.[`ISBN:${isbn}`];
  const g: Achado = valor(livrosGoogle)?.items?.[0] ? daGoogle(valor(livrosGoogle).items[0]) : {};
  const titulo = arrumar(b?.title && b.subtitle ? `${b.title}: ${b.subtitle}` : b?.title) || g.title || arrumar(o?.title);
  if (!titulo) {
    if ([cbl, aberta].every((r) => r.status === 'rejected')) throw new Erro('A busca de livros não respondeu. Tente de novo ou cadastre à mão.', 503);
    return null;
  }
  const livro: FoundBook = {
    isbn,
    title: titulo,
    author: arrumar(b?.authors?.[0]) || g.author || o?.authors?.[0]?.name || '',
    pages: b?.page_count || g.pages || o?.number_of_pages || valor(daqui)?.paginas || null,
    cover: b?.cover_url || g.cover || o?.cover?.large || capasPorIsbn(isbn)[0],
  };
  // Só guarda resposta completa: base fora do ar agora pode responder na próxima.
  if ([cbl, aberta, livrosGoogle].every((r) => r.status === 'fulfilled') && livro.pages) {
    if (guardados.size > 1000) guardados.clear();
    guardados.set(isbn, livro);
  }
  return livro;
}

async function porTexto(q: string): Promise<FoundBook[]> {
  const [aberta, livrosGoogle] = await Promise.allSettled([
    json(`https://openlibrary.org/search.json?limit=20&lang=pt&fields=key,title,author_name,cover_i,number_of_pages_median,editions,editions.key,editions.title,editions.isbn,editions.cover_i,editions.language&q=${encodeURIComponent(q)}`),
    google(q, 15),
  ]);
  if (aberta.status === 'rejected' && (livrosGoogle.status === 'rejected' || !livrosGoogle.value)) throw new Erro('A busca de livros não respondeu. Tente de novo ou cadastre à mão.', 503);
  const lista: Achado[] = livrosGoogle.status === 'fulfilled' ? (livrosGoogle.value?.items ?? []).map(daGoogle) : [];
  if (aberta.status === 'fulfilled') {
    const palavras = simples(q).split(/\s+/).filter((p) => p.length > 2);
    for (const d of aberta.value?.docs ?? []) {
      const e = d.editions?.docs?.[0];
      // A base procura também dentro do texto dos livros. Só interessa o que bate com título ou autor.
      const alvo = simples([d.title, e?.title, ...(d.author_name ?? [])].join(' '));
      if (palavras.filter((p) => alvo.includes(p)).length < palavras.length * 0.6) continue;
      const portugues = e?.language?.includes('por');
      lista.push({
        title: arrumar((portugues && e.title) || d.title), author: d.author_name?.[0] ?? '', cover: capaDaOpenLibrary((portugues && e.cover_i) || d.cover_i),
        pages: d.number_of_pages_median ?? null, isbn: portugues ? (e.isbn?.map((i: string) => lerIsbn(i)).find(Boolean) ?? '') : '',
      });
    }
  }
  const vistos = new Set<string>();
  return lista
    .filter((l) => {
      const chave = `${l.title}|${l.author}`.toLowerCase();
      if (!l.title || vistos.has(chave)) return false;
      vistos.add(chave);
      return true;
    })
    .slice(0, 15)
    .map((l) => ({ isbn: l.isbn || '', title: l.title!.slice(0, 255), author: (l.author ?? '').slice(0, 180), pages: l.pages ?? null, cover: l.cover ?? null }));
}

export async function procurarLivros(termo: string, tenant: number): Promise<FoundBook[]> {
  const q = termo.trim().slice(0, 120);
  if (pareceIsbn(q)) {
    const isbn = lerIsbn(q);
    if (!isbn) throw new Erro('Este código não confere. São 13 números, perto do código de barras.');
    const livro = await porIsbn(isbn, tenant);
    return livro ? [livro] : [];
  }
  if (q.length < 3) return [];
  return porTexto(q);
}

// ---- Capas ----

/** Candidatas a capa: primeiro as da própria edição, depois as de livros com o mesmo título. */
export async function procurarCapas(titulo: string, autor: string, codigo: string): Promise<string[]> {
  const isbn = lerIsbn(codigo);
  const capas = isbn ? capasPorIsbn(isbn) : [];
  const nome = simples(titulo.trim().slice(0, 120));
  if (nome.length > 2) {
    const achados = await porTexto(`${titulo} ${autor}`.trim().slice(0, 160)).catch(() => []);
    for (const l of achados.filter((x) => simples(x.title).startsWith(nome.split(':')[0].trim()))) {
      if (l.cover) capas.push(l.cover);
      if (l.isbn) capas.push(capasPorIsbn(l.isbn)[1]);
    }
  }
  return [...new Set(capas)].slice(0, 6);
}

/** Largura de um JPEG ou PNG, lida do cabeçalho. */
function largura(b: Buffer): number {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return b.readUInt32BE(16);
  for (let i = 2; i + 9 < b.length && b[i] === 0xff; i += 2 + b.readUInt16BE(i + 2)) {
    if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(b[i + 1])) return b.readUInt16BE(i + 7);
  }
  return 0;
}

const CAPAS = ['openlibrary.org', 'archive.org', 'books.google.com', 'books.google.com.br', 'googleusercontent.com', 'mercadoeditorial.org'];
const permitida = (url: URL) => url.protocol === 'https:' && !url.port && CAPAS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`));

/** Busca a capa pelo servidor, só nas bases conhecidas, conferindo cada redirecionamento. */
export async function baixarCapa(endereco: string): Promise<{ tipo: string; dados: ArrayBuffer }> {
  let url = URL.canParse(endereco) ? new URL(endereco) : null;
  for (let salto = 0; url && permitida(url) && salto < 5; salto += 1) {
    const r: Response = await fetch(url, { headers: NAVEGADOR, redirect: 'manual', signal: AbortSignal.timeout(PRAZO) });
    if (r.status >= 300 && r.status < 400) {
      const proximo = r.headers.get('location');
      url = proximo && URL.canParse(proximo, url) ? new URL(proximo, url) : null;
      continue;
    }
    const tipo = r.headers.get('content-type')?.split(';')[0] ?? '';
    if (!r.ok || !['image/jpeg', 'image/png', 'image/webp'].includes(tipo) || Number(r.headers.get('content-length') ?? 0) > 4_000_000) break;
    const dados = await r.arrayBuffer();
    if (dados.byteLength > 4_000_000 || dados.byteLength < 500) break;
    // Sem capa de verdade, o Google ignora o tamanho pedido e devolve um desenho genérico de 128 px.
    if (endereco.includes('vid=ISBN') && largura(Buffer.from(dados)) < 200) break;
    return { tipo, dados };
  }
  throw new Erro('Capa não encontrada.', 404);
}

/** Para /api/health?livros=1: o servidor alcança as bases de livros? */
let ultima: { em: number; valor: Record<string, string> } | null = null;
export async function saudeDosLivros() {
  if (ultima && Date.now() - ultima.em < 600_000) return ultima.valor;
  const testar = (p: Promise<unknown>) => p.then((r) => (r ? 'ok' : 'vazio'), (e) => String((e as Error).message).slice(0, 60));
  const [cbl, openlibrary, googlebooks, capas, genericaBarrada] = await Promise.all([
    testar(json('https://brasilapi.com.br/api/isbn/v1/9788535914849')),
    testar(json('https://openlibrary.org/search.json?limit=1&fields=title&q=biblia')),
    process.env.GOOGLE_BOOKS_KEY ? testar(google('biblia', 1)).then((r) => r.replace(/key=\S+/, '')) : 'sem chave',
    testar(baixarCapa(capasPorIsbn('9788535914849')[1])),
    baixarCapa(capasPorIsbn('9788578601775')[1]).then(() => 'não', (e) => (e instanceof Erro ? 'ok' : String((e as Error).message).slice(0, 60))),
  ]);
  ultima = { em: Date.now(), valor: { cbl, openlibrary, googlebooks, capas, genericaBarrada } };
  return ultima.valor;
}
