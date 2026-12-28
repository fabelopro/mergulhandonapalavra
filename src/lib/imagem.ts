/** Reduz a imagem no aparelho antes de enviar. Devolve JPEG e a proporção original. */
export async function reduzirImagem(arquivo: File, maximo: number, limite = 1_000_000): Promise<{ dados: string; a: number } | null> {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const escala = Math.min(1, maximo / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * escala));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * escala));
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const qualidade of [0.9, 0.82, 0.7, 0.5]) {
      const dados = canvas.toDataURL('image/jpeg', qualidade);
      if (dados.length < limite) return { dados, a: canvas.width / canvas.height };
    }
    return null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
