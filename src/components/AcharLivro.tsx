import { useEffect, useRef, useState } from 'react';
import type { AppState, FoundBook } from '../lib/tipos';
import { lerIsbn, pareceIsbn } from '../lib/isbn';
import { criarLeitor, lerDaFoto } from '../lib/leitor';
import { reduzirImagem } from '../lib/imagem';
import { BookCover, Icone } from './brand';
import { TrocarVista, useVista } from './Vista';

/** Livro escolhido, com a capa já no formato que o app guarda. */
export type Escolhido = Omit<FoundBook, 'cover'> & { cover: string | null };

const enderecoDaCapa = (url: string) => `/api/livros?capa=${encodeURIComponent(url)}`;

async function procurar(q: string): Promise<FoundBook[]> {
  const r = await fetch(`/api/livros?q=${encodeURIComponent(q)}`).catch(() => null);
  if (!r) throw new Error('Sem conexão. Confira sua internet.');
  const corpo = await r.json().catch(() => null);
  if (!r.ok) throw new Error(corpo?.erro ?? 'A busca não respondeu. Tente de novo.');
  return corpo.livros;
}

async function trazerCapa(url: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const r = await fetch(enderecoDaCapa(url));
    if (!r.ok) return null;
    return (await reduzirImagem(new File([await r.blob()], 'capa'), 1000))?.dados ?? null;
  } catch {
    return null;
  }
}

/** Adicionar livro: ler o código de barras, ou procurar por título, autor ou ISBN. */
export function AcharLivro({ state, camera: jaComCamera = false, onEscolher, onBook, onBack }: { state: AppState; camera?: boolean; onEscolher: (livro: Escolhido | null) => void; onBook: (id: string) => void; onBack: () => void }) {
  const [termo, setTermo] = useState('');
  const [camera, setCamera] = useState(jaComCamera);
  const [resposta, setResposta] = useState<{ q: string; livros: FoundBook[] } | null>(null);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [vista, setVista] = useVista('busca');
  const vez = useRef(0);

  const escolher = async (livro: FoundBook) => {
    const meu = livro.isbn && state.books.find((b) => b.isbn === livro.isbn);
    if (meu) return onBook(meu.id);
    vez.current += 1;
    setOcupado(true);
    // Resultado por título costuma vir incompleto: a edição brasileira completa autor e páginas.
    const edicao = livro.isbn && !livro.pages ? (await procurar(livro.isbn).catch(() => []))[0] : undefined;
    onEscolher({ ...livro, author: livro.author || edicao?.author || '', pages: livro.pages ?? edicao?.pages ?? null, cover: (await trazerCapa(livro.cover)) ?? (await trazerCapa(edicao?.cover ?? null)) });
  };

  const buscar = async (q: string, abrirUnico = false) => {
    const minha = ++vez.current;
    setErro('');
    setOcupado(true);
    try {
      const livros = await procurar(q);
      if (minha !== vez.current) return;
      setResposta({ q, livros });
      if (abrirUnico && livros.length === 1) return void escolher(livros[0]);
    } catch (e) {
      if (minha === vez.current) { setErro((e as Error).message); setResposta(null); }
    }
    if (minha === vez.current) setOcupado(false);
  };

  // Código completo abre direto; título espera a pessoa parar de digitar.
  useEffect(() => {
    const q = termo.trim();
    const isbn = lerIsbn(q);
    if (!isbn && (q.length < 3 || /^[\d\s-]+$/.test(q))) { vez.current += 1; setResposta(null); setErro(''); setOcupado(false); return; }
    const espera = setTimeout(() => void buscar(isbn ?? q, Boolean(isbn)), isbn ? 0 : 600);
    return () => clearTimeout(espera);
  }, [termo]);

  const codigo = resposta && pareceIsbn(resposta.q) ? resposta.q : '';
  const manual = () => onEscolher(codigo ? { isbn: codigo, title: '', author: '', pages: null, cover: null } : null);

  return (
    <>
      <header className="topo barra"><button className="icone" onClick={onBack} aria-label="Voltar"><Icone nome="volta" /></button><h1>Adicionar livro</h1><span className="icone" /></header>
      <form className="achar" role="search" onSubmit={(e) => { e.preventDefault(); if (termo.trim().length > 2) void buscar(termo.trim(), pareceIsbn(termo)); }}>
        <label className="busca"><Icone nome="busca" tamanho={20} /><input type="search" enterKeyHint="search" aria-label="Título, autor ou ISBN" placeholder="Título, autor ou ISBN" value={termo} onChange={(e) => setTermo(e.target.value)} autoComplete="off" /></label>
      </form>

      {!resposta && !ocupado && !erro && (
        <button className="escanear" onClick={() => setCamera(true)}>
          <span className="barras" aria-hidden="true" />
          <strong>Ler o código de barras</strong>
          <small>Fica na contracapa do livro</small>
        </button>
      )}

      <div aria-live="polite">
        {ocupado && <p className="procurando">Procurando…</p>}
        {erro && <p className="error" role="alert" style={{ marginTop: 18 }}>{erro}</p>}
        {!ocupado && resposta?.livros.length === 0 && <div className="nao-achei"><h2>{codigo ? 'Não achei este código' : `Nada com “${resposta.q}”`}</h2><p className="muted">{codigo ? 'Nem toda edição está nas bases. Cadastre à mão, o código já vai preenchido.' : 'Tente outra parte do título ou o nome do autor.'}</p></div>}
      </div>
      {!ocupado && resposta && resposta.livros.length > 0 && (<>
        <div className="linha achados-topo"><p className="contagem">{resposta.livros.length} {resposta.livros.length === 1 ? 'livro' : 'livros'}</p><TrocarVista vista={vista} mudar={setVista} /></div>
        <ul className={vista === 'grade' ? 'estantes' : 'achados'}>
          {resposta.livros.map((l, i) => {
            const tenho = l.isbn && state.books.some((b) => b.isbn === l.isbn);
            return (
              <li key={i}><button onClick={() => void escolher(l)}>
                <CapaAchada livro={l} />
                <span><strong>{l.title}</strong><small>{l.author}</small>{(tenho || l.pages) && <small className="num">{tenho ? 'Já está na sua biblioteca' : `${l.pages} páginas`}</small>}</span>
              </button></li>
            );
          })}
        </ul>
      </>)}

      <button className={resposta?.livros.length === 0 || erro ? 'btn largo' : 'btn-subtle a-mao'} onClick={manual}>Cadastrar à mão</button>
      {camera && <Camera onFechar={() => setCamera(false)} onCodigo={(isbn) => { setCamera(false); setTermo(isbn); }} />}
    </>
  );
}

function CapaAchada({ livro }: { livro: FoundBook }) {
  const [falhou, setFalhou] = useState(false);
  return livro.cover && !falhou ? <img className="cover-img" src={enderecoDaCapa(livro.cover)} alt="" loading="lazy" onError={() => setFalhou(true)} /> : <BookCover title={livro.title} author={livro.author} />;
}

function Camera({ onCodigo, onFechar }: { onCodigo: (isbn: string) => void; onFechar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const foto = useRef<HTMLInputElement>(null);
  const trilha = useRef<MediaStreamTrack | null>(null);
  const [estado, setEstado] = useState<'abrindo' | 'lendo' | 'sem-camera'>('abrindo');
  const [luz, setLuz] = useState<boolean | null>(null);
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    dialogo.current?.showModal();
    let vivo = true;
    let fluxo: MediaStream | null = null;
    void (async () => {
      try {
        fluxo = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
        if (!vivo) return fluxo.getTracks().forEach((t) => t.stop());
        trilha.current = fluxo.getVideoTracks()[0];
        const pode = (trilha.current.getCapabilities?.() ?? {}) as { torch?: boolean; focusMode?: string[] };
        if (pode.torch) setLuz(false);
        if (pode.focusMode?.includes('continuous')) void trilha.current.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => {});
        video.current!.srcObject = fluxo;
        await video.current!.play();
        const ler = await criarLeitor();
        if (!vivo) return;
        setEstado('lendo');
        let anterior = '';
        while (vivo) {
          const isbn = await ler(video.current!).catch(() => null);
          // Duas leituras iguais seguidas evitam abrir o livro errado.
          if (vivo && isbn && isbn === anterior) { navigator.vibrate?.(60); return onCodigo(isbn); }
          if (isbn) anterior = isbn;
          await new Promise((r) => setTimeout(r, 120));
        }
      } catch {
        if (vivo) setEstado('sem-camera');
      }
    })();
    return () => { vivo = false; fluxo?.getTracks().forEach((t) => t.stop()); };
  }, []);

  return (
    <dialog ref={dialogo} className="camera" onClose={onFechar} aria-label="Ler o código de barras">
      <video ref={video} playsInline muted hidden={estado === 'sem-camera'} />
      <button className="icone fechar" onClick={() => dialogo.current?.close()} aria-label="Fechar câmera"><Icone nome="fecha" /></button>
      {estado === 'sem-camera' ? (
        <div className="sem-camera"><h2>A câmera não abriu</h2><p>Libere a câmera para este site nas permissões do navegador, ou tire uma foto do código.</p></div>
      ) : (
        <><div className="mira" aria-hidden="true" /><p className="dica" role="status">{aviso || (estado === 'lendo' ? 'Encaixe o código de barras no quadro' : 'Abrindo a câmera…')}</p></>
      )}
      <div className="camera-acoes">
        <button onClick={() => foto.current?.click()}>Usar foto</button>
        {luz !== null && <button aria-pressed={luz} onClick={() => { const nova = !luz; void trilha.current?.applyConstraints({ advanced: [{ torch: nova } as MediaTrackConstraintSet] }).then(() => setLuz(nova), () => setLuz(null)); }}>{luz ? 'Apagar luz' : 'Acender luz'}</button>}
        <button onClick={() => dialogo.current?.close()}>Digitar código</button>
      </div>
      {estado === 'sem-camera' && aviso && <p className="dica" role="alert">{aviso}</p>}
      <input ref={foto} type="file" accept="image/*" capture="environment" hidden onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        setAviso('Lendo a foto…');
        const isbn = await lerDaFoto(f);
        if (isbn) onCodigo(isbn);
        else setAviso('Não consegui ler. Aproxime mais o código e evite reflexo.');
      }} />
    </dialog>
  );
}
