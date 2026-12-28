/** Aceita ISBN de 10 ou 13 números, com ou sem traços. Devolve sempre o de 13, ou null se não conferir. */
export function lerIsbn(valor: string): string | null {
  const limpo = valor.toUpperCase().replace(/[^0-9X]/g, '');
  if (/^97[89]\d{10}$/.test(limpo)) return digito13(limpo) === limpo[12] ? limpo : null;
  if (/^\d{9}[\dX]$/.test(limpo)) {
    const soma = [...limpo].reduce((total, c, i) => total + (10 - i) * (c === 'X' ? 10 : Number(c)), 0);
    if (soma % 11) return null;
    const base = `978${limpo.slice(0, 9)}`;
    return base + digito13(base);
  }
  return null;
}

const digito13 = (codigo: string) => String((10 - ([...codigo.slice(0, 12)].reduce((total, c, i) => total + Number(c) * (i % 2 ? 3 : 1), 0) % 10)) % 10);

/** Parece um código, e não um título? */
export const pareceIsbn = (valor: string) => /^[\d\s-]{9,20}[\dXx]$/.test(valor.trim());
