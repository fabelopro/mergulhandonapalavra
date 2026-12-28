import { useEffect, useRef, useState } from 'react';
import type { AppState } from '../lib/tipos';
import { reduzirImagem } from '../lib/imagem';
import type { Agir } from './Livros';

export const enderecoDaCapa = (url: string) => `/api/livros?capa=${encodeURIComponent(url)}`;

/** Traz a capa pelo servidor, já no formato que o app guarda. */
export async function trazerCapa(url: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const r = await fetch(enderecoDaCapa(url));
    if (!r.ok) return null;
    return (await reduzirImagem(new File([await r.blob()], 'capa'), 1000))?.dados ?? null;
  } catch {
    return null;
  }
}

type Dados = { titulo: string; autor: string; isbn: string };

async function procurarCapas({ titulo, autor, isbn }: Dados): Promise<string[]> {
  const r = await fetch(`/api/livros?${new URLSearchParams({ capas: '1', titulo, autor, isbn })}`).catch(() => null);
  return r?.ok ? ((await r.json()).capas ?? []) : [];
}

/** Capas achadas para o livro do formulário. Livro novo já recebe a primeira; a pessoa troca com um toque. */
export function CapasAchadas({ dados, sozinha, escolher }: { dados: Dados; sozinha: boolean; escolher: (capa: string, porMim: boolean) => void }) {
  const [capas, setCapas] = useState<string[]>([]);
  const [estado, setEstado] = useState<'' | 'buscando' | 'nada'>('');
  const [escolhida, setEscolhida] = useState('');
  const vez = useRef(0);
  const automatica = useRef(sozinha);
  automatica.current = sozinha;

  const pegar = async (url: string, porMim: boolean, minha = vez.current) => {
    const capa = await trazerCapa(url);
    if (minha !== vez.current) return true;
    if (!capa) { setCapas((c) => c.filter((x) => x !== url)); return false; }
    if (!porMim && !automatica.current) return true;
    setEscolhida(url);
    escolher(capa, porMim);
    return true;
  };

  useEffect(() => {
    const minha = ++vez.current;
    if (dados.isbn.replace(/\D/g, '').length < 9 && dados.titulo.trim().length < 3) { setCapas([]); setEstado(''); return; }
    const espera = setTimeout(async () => {
      setEstado('buscando');
      const achadas = await procurarCapas(dados);
      if (minha !== vez.current) return;
      setCapas(achadas);
      let deu = !automatica.current && achadas.length > 0;
      if (automatica.current) for (const url of achadas) if (await pegar(url, false, minha)) { deu = true; break; }
      if (minha === vez.current) setEstado(deu ? '' : 'nada');
    }, 700);
    return () => clearTimeout(espera);
  }, [dados.titulo, dados.autor, dados.isbn]);

  return (
    <div className="capas-achadas" aria-live="polite">
      {estado === 'buscando' && <p>Procurando a capa…</p>}
      {capas.length > 0 && <div role="group" aria-label="Capas encontradas">{capas.map((url, i) => <button type="button" key={url} aria-pressed={escolhida === url} aria-label={`Usar a capa ${i + 1}`} onClick={() => void pegar(url, true)}><img src={enderecoDaCapa(url)} alt="" onError={() => setCapas((c) => c.filter((x) => x !== url))} /></button>)}</div>}
      {estado === 'nada' && capas.length === 0 && <p>{dados.isbn ? 'Não achei a capa desta edição. Uma foto resolve.' : 'Não achei pela busca do título. Com o ISBN ela costuma vir sozinha.'}</p>}
    </div>
  );
}

const JA_TENTEI = 'capas-tentadas';
const tentados = (): string[] => { try { return JSON.parse(localStorage.getItem(JA_TENTEI) ?? '[]'); } catch { return []; } };
export const naoProcurarCapa = (livro: string) => { try { localStorage.setItem(JA_TENTEI, JSON.stringify([...new Set([...tentados(), livro])].slice(-500))); } catch { /* sem armazenamento, tenta de novo na próxima */ } };

/** Livros cadastrados antes, com ISBN e sem capa: procura uma vez por aparelho, em silêncio. */
export function useCapasQueFaltam(state: AppState, agir: Agir) {
  const rodou = useRef(false);
  useEffect(() => {
    if (rodou.current) return;
    rodou.current = true;
    let vivo = true;
    void (async () => {
      const antes = tentados();
      for (const b of state.books.filter((x) => !x.cover && x.isbn && !antes.includes(x.id)).slice(0, 10)) {
        for (const url of await procurarCapas({ titulo: '', autor: '', isbn: b.isbn })) {
          const capa = await trazerCapa(url);
          if (!vivo) return;
          if (capa) { await agir('capaSalvar', { livro: b.id, capa }); break; }
        }
        if (!vivo) return;
        naoProcurarCapa(b.id);
      }
    })();
    return () => { vivo = false; rodou.current = false; };
  }, []);
}
