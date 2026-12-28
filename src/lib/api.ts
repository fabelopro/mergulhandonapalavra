/** Chamada às rotas do servidor. Lança Error com mensagem pronta para mostrar. */
export async function api<T = any>(caminho: 'app' | 'conta' | 'painel', acao?: string, dados: Record<string, unknown> = {}): Promise<T> {
  let resposta: Response;
  try {
    resposta = await fetch(`/api/${caminho}`, acao ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...dados, acao }) } : undefined);
  } catch {
    throw new Error('Sem conexão. Confira sua internet.');
  }
  const corpo = await resposta.json().catch(() => null);
  if (!resposta.ok) throw Object.assign(new Error(corpo?.erro ?? 'Não deu certo agora. Tente de novo em instantes.'), { status: resposta.status });
  return corpo;
}

export const aplicarTema = (tema: 'light' | 'dark') => {
  document.documentElement.dataset.theme = tema;
  try { localStorage.setItem('mergulhando-tema', tema); } catch { /* sem armazenamento */ }
};

export const temaSalvo = (): 'light' | 'dark' => {
  try {
    const salvo = localStorage.getItem('mergulhando-tema');
    if (salvo === 'light' || salvo === 'dark') return salvo;
  } catch { /* sem armazenamento */ }
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};
