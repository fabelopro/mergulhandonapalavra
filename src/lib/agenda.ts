/** Arquivo .ics: abre no calendário do celular ou do computador. */
export function baixarAgenda({ titulo, inicio, fim, local = '', descricao = '', diario = false }: { titulo: string; inicio: string; fim?: string | null; local?: string; descricao?: string; diario?: boolean }) {
  const utc = (l: string) => new Date(`${l.slice(0, 16)}:00-03:00`).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const limpo = (t: string) => t.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
  const termina = fim ?? new Date(Date.parse(`${inicio.slice(0, 16)}:00Z`) + (diario ? 20 : 90) * 60_000).toISOString().slice(0, 16);
  const linhas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mergulhando na Palavra//PT-BR', 'BEGIN:VEVENT', `UID:${crypto.randomUUID()}@mergulhando`, `DTSTAMP:${utc(new Date(Date.now() - 3 * 3_600_000).toISOString())}`, `DTSTART:${utc(inicio)}`, `DTEND:${utc(termina)}`, `SUMMARY:${limpo(titulo)}`, local && `LOCATION:${limpo(local)}`, descricao && `DESCRIPTION:${limpo(descricao)}`, diario && 'RRULE:FREQ=DAILY', 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${limpo(titulo)}`, `TRIGGER:${diario ? 'PT0M' : '-PT1H'}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean);
  const url = URL.createObjectURL(new Blob([linhas.join('\r\n')], { type: 'text/calendar' }));
  Object.assign(document.createElement('a'), { href: url, download: 'mergulhando.ics' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
