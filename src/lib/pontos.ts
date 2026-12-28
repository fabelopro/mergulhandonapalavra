import { inicioDaSemana, somarDias } from './datas';

/**
 * Regras do jogo, usadas pelo servidor e pelas telas. A ideia é premiar a
 * constância: ler 200 páginas num dia vale o mesmo que cumprir a meta.
 */
export const PONTOS = { missao: 10, meta: 10, espalhe: 5, plano: 5, semanaPerfeita: 30, turma: 20, objetivo: 50 } as const;

/** Missões por pessoa, na semana, para a turma bater a meta. */
export const META_DA_TURMA = 5;
export const TURMA_MINIMA = 3;

const FAIXAS: [number, string][] = [[10, 'Abissal'], [7, 'Águas profundas'], [5, 'Mar aberto'], [3, 'Recife'], [1, 'Superfície']];

/** O nível n começa em 50 × n × (n − 1): 100, 300, 600, 1.000, 1.500… Sobe rápido no começo e depois pede constância. */
const comecoDoNivel = (n: number) => 50 * n * (n - 1);
export function nivelDe(pontos: number) {
  let n = 1;
  while (comecoDoNivel(n + 1) <= pontos) n += 1;
  const de = comecoDoNivel(n);
  const ate = comecoDoNivel(n + 1);
  return { n, nome: FAIXAS.find(([m]) => n >= m)![1], feito: pontos - de, total: ate - de };
}

/**
 * Dias seguidos com fôlego: cada 7 dias rendem uma reserva (até 2), que cobre
 * sozinha um dia perdido. Hoje só entra na conta depois de feito.
 */
export function sequencia(dias: Iterable<string>, hoje: string) {
  const feitos = new Set(dias);
  let atual = 0;
  let reservas = 0;
  let maior = 0;
  const primeiro = [...feitos].sort()[0];
  for (let d = primeiro; d && d <= hoje; d = somarDias(d, 1)) {
    if (feitos.has(d)) {
      atual += 1;
      if (atual % 7 === 0) reservas = Math.min(2, reservas + 1);
    } else if (d !== hoje) {
      if (reservas && atual) reservas -= 1;
      else atual = reservas = 0;
    }
    maior = Math.max(maior, atual);
  }
  return { atual, reservas, maior };
}

/** Segunda-feira de cada semana com os sete dias feitos. */
export function semanasPerfeitas(dias: Iterable<string>): string[] {
  const semanas = new Map<string, number>();
  for (const d of new Set(dias)) semanas.set(inicioDaSemana(d), (semanas.get(inicioDaSemana(d)) ?? 0) + 1);
  return [...semanas].filter(([, n]) => n >= 7).map(([s]) => s);
}
