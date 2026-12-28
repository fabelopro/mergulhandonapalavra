import type { APIContext, APIRoute } from 'astro';

/** Erro com mensagem segura para mostrar a quem usa. */
export class Erro extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export type Dados = Record<string, unknown>;

const TAMANHO_MAXIMO = 1_100_000;

export const responder = (corpo: unknown, status = 200) => Response.json(corpo, { status, headers: { 'Cache-Control': 'no-store' } });

export function rota(trabalho: (ctx: APIContext) => Promise<unknown>): APIRoute {
  return async (ctx) => {
    try {
      const resultado = await trabalho(ctx);
      return resultado instanceof Response ? resultado : responder(resultado ?? { ok: true });
    } catch (error) {
      if (error instanceof Erro) return responder({ erro: error.message }, error.status);
      console.error('[api]', ctx.url.pathname, (error as { code?: string }).code ?? '', (error as Error).message);
      return responder({ erro: 'Não deu certo agora. Tente de novo em instantes.' }, 500);
    }
  };
}

/** Lê o JSON e recusa pedido vindo de outro site (CSRF). */
export async function lerCorpo({ request }: APIContext): Promise<Dados> {
  const origem = request.headers.get('origin');
  const permitidos = [request.headers.get('host'), request.headers.get('x-forwarded-host'), process.env.SITE_URL && URL.canParse(process.env.SITE_URL) ? new URL(process.env.SITE_URL).host : null];
  if (!origem || !URL.canParse(origem) || !permitidos.includes(new URL(origem).host)) throw new Erro('Pedido recusado.', 403);
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new Erro('Formato inválido.', 415);
  if (Number(request.headers.get('content-length') ?? 0) > TAMANHO_MAXIMO) throw new Erro('Arquivo grande demais.', 413);
  const texto = await request.text();
  if (texto.length > TAMANHO_MAXIMO) throw new Erro('Arquivo grande demais.', 413);
  try {
    const corpo = JSON.parse(texto);
    if (corpo && typeof corpo === 'object' && !Array.isArray(corpo)) return corpo;
  } catch {
    // cai no erro abaixo
  }
  throw new Erro('Formato inválido.');
}

// ---- Validação de campos ----

export function texto(dados: Dados, campo: string, rotulo: string, { max = 180, obrigatorio = true } = {}): string {
  const valor = typeof dados[campo] === 'string' ? (dados[campo] as string).trim() : '';
  if (obrigatorio && !valor) throw new Erro(`Preencha: ${rotulo}.`);
  if (valor.length > max) throw new Erro(`${rotulo}: use até ${max} caracteres.`);
  return valor;
}

export function inteiro(dados: Dados, campo: string, rotulo: string, { min = 0, max = 1_000_000 } = {}): number {
  const valor = Number(dados[campo]);
  if (dados[campo] === '' || dados[campo] == null || !Number.isInteger(valor) || valor < min || valor > max) throw new Erro(`${rotulo}: valor inválido.`);
  return valor;
}

export const inteiroOuNulo = (dados: Dados, campo: string, rotulo: string, limites?: { min?: number; max?: number }): number | null =>
  dados[campo] === '' || dados[campo] == null ? null : inteiro(dados, campo, rotulo, limites);

export function opcao<T extends string>(dados: Dados, campo: string, rotulo: string, opcoes: readonly T[]): T {
  if (!opcoes.includes(dados[campo] as T)) throw new Erro(`${rotulo}: escolha uma opção.`);
  return dados[campo] as T;
}

export function email(dados: Dados): string {
  const valor = texto(dados, 'email', 'E-mail', { max: 191 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)) throw new Erro('E-mail inválido.');
  return valor;
}

export function dataOuNulo(dados: Dados, campo: string, rotulo: string): string | null {
  const valor = texto(dados, campo, rotulo, { obrigatorio: false });
  if (!valor) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor) || Number.isNaN(Date.parse(valor))) throw new Erro(`${rotulo}: data inválida.`);
  return valor;
}
