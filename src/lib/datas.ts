/** "Hoje" do app é sempre o dia em São Paulo, no aparelho e no servidor. */
export const hojeIso = (): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

/** O Brasil não tem horário de verão: São Paulo é sempre UTC-3. O banco guarda UTC. */
export const localParaUtc = (local: string): string => new Date(`${local.slice(0, 16)}:00-03:00`).toISOString().slice(0, 19).replace('T', ' ');
export const utcParaLocal = (utc: string): string => new Date(Date.parse(`${utc.slice(0, 19).replace(' ', 'T')}Z`) - 3 * 3_600_000).toISOString().slice(0, 16);
/** Recebe a data local (AAAA-MM-DDTHH:MM). */
export const formatarHora = (local: string): string => local.slice(11, 16).replace(':00', 'h').replace(':', 'h');

export function somarDias(iso: string, dias: number): string {
  const data = new Date(`${iso}T12:00:00Z`);
  data.setUTCDate(data.getUTCDate() + dias);
  return data.toISOString().slice(0, 10);
}

/** Segunda-feira da semana do dia informado. */
export const inicioDaSemana = (iso: string): string => somarDias(iso, -((new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7));

export const formatarDia = (iso: string, opcoes: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }): string =>
  new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('pt-BR', { ...opcoes, timeZone: 'UTC' });
