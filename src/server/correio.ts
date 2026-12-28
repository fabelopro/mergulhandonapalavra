import nodemailer, { type Transporter } from 'nodemailer';

/** Envio de e-mail. Liga sozinho quando SMTP_USER e SMTP_PASS existem na hospedagem. Padrão: e-mail da Hostinger. */

const variavel = (nome: string) => (process.env[nome] ?? '').trim().replace(/^(["'])(.*)\1$/, '$2');
export const correioLigado = () => Boolean(variavel('SMTP_USER') && variavel('SMTP_PASS') && process.env.SITE_URL);

let carteiro: Transporter | undefined;
const conexao = () => {
  const porta = Number(variavel('SMTP_PORT')) || 465;
  return (carteiro ??= nodemailer.createTransport({ host: variavel('SMTP_HOST') || 'smtp.hostinger.com', port: porta, secure: porta === 465, requireTLS: porta !== 465, auth: { user: variavel('SMTP_USER'), pass: variavel('SMTP_PASS') }, connectionTimeout: 10_000, socketTimeout: 15_000 }));
};

const seguro = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Mensagem com um botão. O link sempre usa SITE_URL, nunca o endereço que veio no pedido. */
export async function enviarEmail(para: string, assunto: string, { titulo, texto, botao, caminho }: { titulo: string; texto: string; botao: string; caminho: string }): Promise<boolean> {
  if (!correioLigado()) return false;
  const link = new URL(caminho, process.env.SITE_URL).href;
  try {
    await conexao().sendMail({
      from: { name: 'Mergulhando na Palavra', address: variavel('MAIL_FROM') || variavel('SMTP_USER') },
      to: para,
      subject: assunto,
      text: `${titulo}\n\n${texto}\n\n${botao}: ${link}\n\nSe não foi você, ignore este e-mail.`,
      html: `<div style="background:#f4f6fb;padding:32px 16px;font-family:Helvetica,Arial,sans-serif;color:#071a3a"><div style="max-width:480px;margin:0 auto;background:#fff;border-radius:18px;padding:32px"><p style="margin:0 0 20px;font-weight:bold;color:#1d4ed8">Mergulhando na Palavra</p><h1 style="margin:0 0 12px;font-size:24px;line-height:1.25">${seguro(titulo)}</h1><p style="margin:0 0 26px;font-size:16px;line-height:1.55">${seguro(texto)}</p><a href="${seguro(link)}" style="display:inline-block;background:#1d4ed8;color:#fff;text-decoration:none;font-weight:bold;font-size:16px;padding:15px 26px;border-radius:14px">${seguro(botao)}</a><p style="margin:28px 0 0;font-size:13px;color:#47566b">Se não foi você, ignore este e-mail.</p></div></div>`,
    });
    return true;
  } catch (erro) {
    console.error('[correio]', (erro as { code?: string }).code ?? '', (erro as Error).message.slice(0, 200));
    return false;
  }
}
