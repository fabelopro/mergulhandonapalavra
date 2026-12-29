import { formatarDia, hojeIso, somarDias } from '../lib/datas';

export const paginas = (n: number) => `${n.toLocaleString('pt-BR')} ${n === 1 ? 'página' : 'páginas'}`;
/** O ano só aparece quando faz falta. */
export const diaCurto = (d: string) => formatarDia(d, { day: 'numeric', month: 'short', ...(d < somarDias(hojeIso(), 330) && d > somarDias(hojeIso(), -330) ? {} : { year: 'numeric' }) }).replace('.', '');
