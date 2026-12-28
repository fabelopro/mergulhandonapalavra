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

async function baixar(url: string): Promise<Response | null> {
  const r = await fetch(url, { headers: NAVEGADOR, signal: AbortSignal.timeout(PRAZO) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`);
  return r;
}
const json = async (url: string): Promise<any> => (await baixar(url))?.json() ?? null;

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
const comChave = (q: string, limite: number): Promise<any> => json(`https://www.googleapis.com/books/v1/volumes?country=BR&maxResults=${limite}&q=${encodeURIComponent(q)}&key=${process.env.GOOGLE_BOOKS_KEY}`);
const semEntidades = (t: string) => t.replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" })[e as string]!);
/** Google Livros. Sem chave, usa o catálogo aberto em Atom, que só cita miniatura quando a capa existe. */
async function google(q: string, limite: number): Promise<Achado[]> {
  if (process.env.GOOGLE_BOOKS_KEY) return ((await comChave(q, limite))?.items ?? []).map(daGoogle);
  const xml = await (await baixar(`https://www.google.com/books/feeds/volumes?lr=pt&max-results=${limite}&q=${encodeURIComponent(q)}`))?.text() ?? '';
  if (!xml.includes('<feed')) throw new Error('google sem catálogo');
  return xml.split('<entry>').slice(1).map((e) => {
    const campo = (nome: string) => [...e.matchAll(new RegExp(`<${nome}[^>]*>([^<]*)</${nome}>`, 'g'))].map((m) => semEntidades(m[1]));
    const id = campo('dc:identifier')[0] ?? '';
    return {
      title: arrumar(campo('title')[0]),
      author: campo('dc:creator')[0] ?? '',
      pages: Number(campo('dc:format').find((f) => /^\d+ pages$/.test(f))?.split(' ')[0]) || null,
      cover: e.includes('/2008/thumbnail') && /^[\w-]+$/.test(id) ? `https://books.google.com/books/content?id=${id}&printsec=frontcover&img=1&zoom=1&fife=w600` : null,
      isbn: campo('dc:identifier').find((x) => x.startsWith('ISBN:978'))?.slice(5) ?? '',
    };
  });
}
/** Apple Books do Brasil: poucos dados, mas capas boas de livros em português. */
const apple = async (q: string): Promise<Achado[]> => ((await json(`https://itunes.apple.com/search?country=br&media=ebook&entity=ebook&limit=8&term=${encodeURIComponent(q)}`))?.results ?? [])
  .map((l: any) => ({ title: arrumar(l.trackName), author: l.artistName ?? '', pages: null, cover: l.artworkUrl100?.replace(/\d+x\d+bb/, '600x600bb') ?? null, isbn: '' }));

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
  const g: Achado = valor(livrosGoogle)?.[0] ?? {};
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
  const [aberta, titulo, geral] = await Promise.allSettled([
    json(`https://openlibrary.org/search.json?limit=20&lang=pt&fields=key,title,author_name,cover_i,number_of_pages_median,editions,editions.key,editions.title,editions.isbn,editions.cover_i,editions.language&q=${encodeURIComponent(q)}`),
    google(`intitle:"${q.replace(/"/g, '')}"`, 10),
    google(q, 15),
  ]);
  if ([aberta, titulo, geral].every((x) => x.status === 'rejected')) throw new Erro('A busca de livros não respondeu. Tente de novo ou cadastre à mão.', 503);
  const palavras = simples(q).split(/\s+/).filter((p) => p.length > 2);
  // As bases procuram também dentro do texto dos livros. Só interessa o que bate com título ou autor.
  const bate = (...partes: (string | undefined)[]) => { const alvo = simples(partes.join(' ')); return palavras.filter((p) => alvo.includes(p)).length >= palavras.length * 0.6; };
  const lista: Achado[] = [titulo, geral].flatMap((x) => (x.status === 'fulfilled' ? x.value : [])).filter((l) => bate(l.title, l.author));
  if (aberta.status === 'fulfilled') {
    for (const d of aberta.value?.docs ?? []) {
      const e = d.editions?.docs?.[0];
      if (!bate(d.title, e?.title, ...(d.author_name ?? []))) continue;
      const portugues = e?.language?.includes('por');
      lista.push({
        title: arrumar((portugues && e.title) || d.title), author: d.author_name?.[0] ?? '', cover: capaDaOpenLibrary((portugues && e.cover_i) || d.cover_i),
        pages: d.number_of_pages_median ?? null, isbn: portugues ? (e.isbn?.map((i: string) => lerIsbn(i)).find(Boolean) ?? '') : '',
      });
    }
  }
  const vistos = new Set<string>();
  // Entre edições iguais, fica a que tem capa.
  lista.sort((a, b) => Number(Boolean(b.cover)) - Number(Boolean(a.cover)));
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

const nomeLimpo = (t: string) => simples(t).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Candidatas a capa. As `certas` vêm primeiro: a própria edição, ou título igual com o mesmo autor.
 * Só essas podem entrar sozinhas; as outras aparecem para a pessoa escolher.
 */
export async function procurarCapas(titulo: string, autor: string, codigo: string): Promise<{ capas: string[]; certas: number }> {
  const isbn = lerIsbn(codigo);
  const certas = isbn ? capasPorIsbn(isbn) : [];
  const talvez: string[] = [];
  const nome = titulo.replace(/"/g, '').trim().slice(0, 120);
  const curto = nomeLimpo(nome.split(':')[0]);
  if (curto.length > 2) {
    const sobrenome = nomeLimpo(autor).split(' ').at(-1) ?? '';
    const buscas = await Promise.allSettled([
      isbn ? google(`isbn:${isbn}`, 1) : Promise.resolve([]),
      sobrenome ? google(`intitle:"${nome.split(':')[0]}" inauthor:${sobrenome}`, 8) : google(`intitle:"${nome.split(':')[0]}"`, 8),
      apple(`${nome} ${autor}`.trim()),
      porTexto(`${nome} ${autor}`.trim()),
    ]);
    for (const l of buscas.flatMap((b) => (b.status === 'fulfilled' ? b.value : []))) {
      if (!l.cover || !l.title) continue;
      const dele = nomeLimpo(l.title);
      const mesmoAutor = !sobrenome || nomeLimpo(l.author ?? '').split(' ').includes(sobrenome);
      if (mesmoAutor && (nomeLimpo(l.title.split(':')[0]) === curto || dele === nomeLimpo(nome))) certas.push(l.cover);
      else if (dele.startsWith(curto)) talvez.push(l.cover);
    }
  }
  const boas = [...new Set(certas)].slice(0, 8);
  return { capas: [...new Set([...boas, ...talvez])].slice(0, 10), certas: boas.length };
}

/** Largura de um JPEG ou PNG, lida do cabeçalho. */
function largura(b: Buffer): number {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return b.readUInt32BE(16);
  for (let i = 2; i + 9 < b.length && b[i] === 0xff; i += 2 + b.readUInt16BE(i + 2)) {
    if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(b[i + 1])) return b.readUInt16BE(i + 7);
  }
  return 0;
}

const CAPAS = ['openlibrary.org', 'archive.org', 'books.google.com', 'books.google.com.br', 'googleusercontent.com', 'mercadoeditorial.org', 'mzstatic.com'];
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
    if (endereco.includes('fife=') && largura(Buffer.from(dados)) < 200) break;
    return { tipo, dados };
  }
  throw new Erro('Capa não encontrada.', 404);
}

/** Para /api/health?livros=1: o servidor alcança as bases de livros? */
let ultima: { em: number; valor: Record<string, string> } | null = null;
export async function saudeDosLivros() {
  if (ultima && Date.now() - ultima.em < 600_000) return ultima.valor;
  const testar = (p: Promise<unknown>) => p.then((r) => (r ? 'ok' : 'vazio'), (e) => String((e as Error).message).slice(0, 60));
  const [cbl, openlibrary, googlebooks, applebooks, capas, genericaBarrada, porTitulo] = await Promise.all([
    testar(json('https://brasilapi.com.br/api/isbn/v1/9788535914849')),
    testar(json('https://openlibrary.org/search.json?limit=1&fields=title&q=biblia')),
    testar(google('intitle:"o peregrino"', 1).then((l) => l.length)).then((r) => r.replace(/key=\S+/, '')),
    testar(apple('o peregrino bunyan').then((l) => l.length)),
    testar(baixarCapa(capasPorIsbn('9788535914849')[1])),
    baixarCapa(capasPorIsbn('9788578601775')[1]).then(() => 'não', (e) => (e instanceof Erro ? 'ok' : String((e as Error).message).slice(0, 60))),
    // De ponta a ponta: título e autor, sem ISBN, até a imagem.
    procurarCapas('O peregrino', 'John Bunyan', '').then(async ({ capas: c, certas }) => { let boas = 0; for (const u of c.slice(0, certas)) boas += await baixarCapa(u).then(() => 1, () => 0); return `${boas} de ${certas}`; }, () => 'falhou'),
  ]);
  ultima = { em: Date.now(), valor: { cbl, openlibrary, googlebooks, applebooks, capas, genericaBarrada, porTitulo } };
  return ultima.valor;
}
