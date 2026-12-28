import { lerIsbn } from './isbn';

/** Leitor de código de barras: usa o do aparelho quando existe; senão, um próprio (funciona no iPhone). */
export type Leitor = (fonte: HTMLVideoElement | HTMLCanvasElement) => Promise<string | null>;

const primeiroIsbn = (codigos: string[]) => codigos.map(lerIsbn).find(Boolean) ?? null;

export async function criarLeitor(): Promise<Leitor> {
  const Nativo = (globalThis as any).BarcodeDetector;
  if (Nativo && (await Nativo.getSupportedFormats().catch(() => [])).includes('ean_13')) {
    const detector = new Nativo({ formats: ['ean_13'] });
    return async (fonte) => primeiroIsbn((await detector.detect(fonte)).map((c: { rawValue: string }) => c.rawValue));
  }
  const [{ prepareZXingModule, readBarcodes }, { default: wasm }] = await Promise.all([import('zxing-wasm/reader'), import('zxing-wasm/reader/zxing_reader.wasm?url')]);
  await prepareZXingModule({ overrides: { locateFile: (caminho: string, prefixo: string) => (caminho.endsWith('.wasm') ? wasm : prefixo + caminho) }, fireImmediately: true });
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  return async (fonte) => {
    const [largura, altura] = fonte instanceof HTMLVideoElement ? [fonte.videoWidth, fonte.videoHeight] : [fonte.width, fonte.height];
    if (!largura) return null;
    const escala = Math.min(1, 1280 / Math.max(largura, altura));
    canvas.width = Math.round(largura * escala);
    canvas.height = Math.round(altura * escala);
    ctx.drawImage(fonte, 0, 0, canvas.width, canvas.height);
    const lidos = await readBarcodes(ctx.getImageData(0, 0, canvas.width, canvas.height), { formats: ['EAN13'], tryHarder: true, maxNumberOfSymbols: 4 });
    return primeiroIsbn(lidos.map((l) => l.text));
  };
}

/** Lê o código de uma foto, para quando a câmera ao vivo não abre. */
export async function lerDaFoto(arquivo: File): Promise<string | null> {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const leitor = await criarLeitor();
    for (const maximo of [1600, 900]) {
      const escala = Math.min(1, maximo / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.naturalWidth * escala);
      canvas.height = Math.round(img.naturalHeight * escala);
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
      const isbn = await leitor(canvas);
      if (isbn) return isbn;
    }
    return null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
