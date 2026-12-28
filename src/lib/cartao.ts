import { MESTRE } from '../components/brand';

/** Cartão 4:5 para WhatsApp e Instagram. Cores e fontes vêm dos tokens da marca. */
export interface Cartao { texto: string; destaque?: string; rodape: string }

const LARGURA = 1080;
const ALTURA = 1350;

const carregar = (src: string) => new Promise<HTMLImageElement>((certo, errado) => { const img = new Image(); img.onload = () => certo(img); img.onerror = errado; img.src = src; });

function quebrar(ctx: CanvasRenderingContext2D, texto: string, largura: number): string[] {
  const linhas: string[] = [];
  let atual = '';
  for (const palavra of texto.split(/\s+/)) {
    const tentativa = atual ? `${atual} ${palavra}` : palavra;
    if (atual && ctx.measureText(tentativa).width > largura) { linhas.push(atual); atual = palavra; } else atual = tentativa;
  }
  return atual ? [...linhas, atual] : linhas;
}

export async function desenharCartao({ texto, destaque, rodape }: Cartao): Promise<Blob> {
  const estilo = getComputedStyle(document.documentElement);
  const cor = (nome: string) => estilo.getPropertyValue(`--${nome}`).trim();
  const serifa = cor('font-serif');
  const reta = cor('font');
  await Promise.all([document.fonts.load(`600 60px ${serifa}`, texto), document.fonts.load(`700 34px ${reta}`, rodape)]).catch(() => {});
  const canvas = document.createElement('canvas');
  canvas.width = LARGURA;
  canvas.height = ALTURA;
  const ctx = canvas.getContext('2d')!;
  const agua = ctx.createLinearGradient(0, 0, LARGURA * 0.35, ALTURA);
  agua.addColorStop(0, cor('fundo-mar'));
  agua.addColorStop(0.55, cor('hero'));
  agua.addColorStop(1, cor('cartao-raso'));
  ctx.fillStyle = agua;
  ctx.fillRect(0, 0, LARGURA, ALTURA);

  const mestre = await carregar(MESTRE.src).catch(() => null);
  if (mestre) {
    const altura = 620;
    const largura = (altura * MESTRE.width) / MESTRE.height;
    ctx.drawImage(mestre, LARGURA - largura - 40, ALTURA - altura + 96, largura, altura);
  }

  const margem = 84;
  let y = 150;
  if (destaque) {
    ctx.fillStyle = cor('gold');
    ctx.font = `700 40px ${reta}`;
    ctx.fillText(destaque, margem, y);
    y += 40;
  }
  const alturaLivre = 830 - y;
  let corpo = 92;
  let linhas: string[] = [];
  for (; corpo >= 28; corpo -= 2) {
    ctx.font = `600 ${corpo}px ${serifa}`;
    linhas = quebrar(ctx, texto, LARGURA - margem * 2);
    if (linhas.length * corpo * 1.24 <= alturaLivre) break;
  }
  ctx.fillStyle = cor('cartao-tinta');
  // Trecho grande demais para o cartão: a tela oferece só o texto.
  if (corpo < 28) throw new Error('longo');
  y += corpo * 0.82;
  for (const linha of linhas) { ctx.fillText(linha, margem, y); y += corpo * 1.24; }

  ctx.font = `700 38px ${reta}`;
  ctx.fillStyle = cor('gold');
  const pes = quebrar(ctx, rodape, 470);
  pes.forEach((p, i) => ctx.fillText(p, margem, Math.max(y + 22, 0) + i * 48));
  ctx.fillStyle = cor('cartao-tinta');
  ctx.font = `700 34px ${reta}`;
  ctx.fillText('Mergulhando', margem, ALTURA - 124);
  ctx.fillText('na Palavra', margem, ALTURA - 82);
  return new Promise((certo, errado) => canvas.toBlob((b) => (b ? certo(b) : errado(new Error('Não deu certo criar a imagem.'))), 'image/png'));
}
