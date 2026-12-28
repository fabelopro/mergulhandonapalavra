import { createHash } from 'node:crypto';
import { generateVAPIDKeys, sendNotification } from 'web-push';
import { db, isDatabaseConfigured } from '../lib/db';
import { hojeIso } from '../lib/datas';
import type { Usuario } from './conta';
import { Erro, texto, type Dados } from './http';

/** Lembrete diário por notificação. As chaves nascem sozinhas e ficam no banco. */

const SERVICOS = ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com', 'notify.windows.com'];

let chaves: Promise<{ publicKey: string; privateKey: string }> | undefined;
const minhasChaves = () => (chaves ??= (async () => {
  await db.gravar('INSERT IGNORE INTO app_secrets (secret_key, secret_value) VALUES (?, ?)', ['vapid', JSON.stringify(generateVAPIDKeys())]);
  return JSON.parse((await db.uma("SELECT secret_value FROM app_secrets WHERE secret_key = 'vapid'"))!.secret_value);
})().catch((erro) => { chaves = undefined; throw erro; }));

export const acoesDeLembrete: Record<string, (dados: Dados, u: Usuario) => Promise<unknown>> = {
  lembreteChave: async () => ({ chave: (await minhasChaves()).publicKey }),

  async lembreteSalvar(dados, u) {
    const hora = texto(dados, 'hora', 'Horário', { max: 5, obrigatorio: false });
    if (!hora) {
      await db.gravar("DELETE FROM user_settings WHERE user_id = ? AND setting_key = 'lembrete'", [u.id]);
      await db.gravar('DELETE FROM push_subscriptions WHERE user_id = ?', [u.id]);
      return;
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw new Erro('Horário inválido.');
    const inscricao = dados.inscricao as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
    if (inscricao) {
      const endereco = String(inscricao.endpoint ?? '');
      const url = URL.canParse(endereco) ? new URL(endereco) : null;
      const { p256dh, auth } = inscricao.keys ?? {};
      if (!url || url.protocol !== 'https:' || url.port || endereco.length > 1000 || !SERVICOS.some((s) => url.hostname === s || url.hostname.endsWith(`.${s}`)) || typeof p256dh !== 'string' || typeof auth !== 'string' || p256dh.length > 200 || auth.length > 60) throw new Erro('Este navegador não aceita notificações.');
      await db.gravar('INSERT INTO push_subscriptions (tenant_id, user_id, endpoint_hash, subscription) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE tenant_id = VALUES(tenant_id), user_id = VALUES(user_id), subscription = VALUES(subscription)', [u.tenant, u.id, createHash('sha256').update(endereco).digest('hex'), JSON.stringify({ endpoint: endereco, keys: { p256dh, auth } })]);
    }
    await db.gravar("INSERT INTO user_settings (tenant_id, user_id, setting_key, setting_value) VALUES (?, ?, 'lembrete', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)", [u.tenant, u.id, JSON.stringify({ hora })]);
  },
};

/** Avisa quem marcou este horário e ainda não leu hoje. Cada pessoa, no máximo uma vez por dia. */
export async function enviarLembretes(agora = new Date()): Promise<number> {
  const hoje = hojeIso();
  const minutos = (agora.getUTCHours() * 60 + agora.getUTCMinutes() - 180 + 1440) % 1440;
  const pessoas = await db.linhas(
    `SELECT u.id, u.name, s.setting_value AS ajuste FROM user_settings s JOIN users u ON u.id = s.user_id
     WHERE s.setting_key = 'lembrete' AND u.is_active = 1 AND u.deleted_at IS NULL
       AND EXISTS (SELECT 1 FROM push_subscriptions p WHERE p.user_id = u.id)
       AND NOT EXISTS (SELECT 1 FROM reminders_sent r WHERE r.user_id = u.id AND r.sent_on = ?)
       AND NOT EXISTS (SELECT 1 FROM reading_logs l WHERE l.user_id = u.id AND l.logged_on = ?)`,
    [hoje, hoje],
  );
  let enviados = 0;
  for (const p of pessoas) {
    const { hora } = typeof p.ajuste === 'string' ? JSON.parse(p.ajuste) : p.ajuste;
    const atraso = minutos - (Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3)));
    if (atraso < 0 || atraso > 60) continue;
    // Quem gravar primeiro envia: dois processos não avisam em dobro.
    if (!(await db.gravar('INSERT IGNORE INTO reminders_sent (user_id, sent_on) VALUES (?, ?)', [p.id, hoje])).afetadas) continue;
    const { publicKey, privateKey } = await minhasChaves();
    const livro = await db.uma("SELECT title, current_page FROM user_books WHERE user_id = ? AND status = 'em_jornada' ORDER BY updated_at DESC LIMIT 1", [p.id]);
    const aviso = JSON.stringify({ titulo: `Hora do mergulho, ${p.name.split(' ')[0]}`, texto: livro ? `${livro.title}, página ${livro.current_page}.` : 'Sua leitura de hoje está esperando.' });
    for (const s of await db.linhas('SELECT id, subscription FROM push_subscriptions WHERE user_id = ?', [p.id])) {
      try {
        await sendNotification(JSON.parse(s.subscription), aviso, { vapidDetails: { subject: process.env.SITE_URL?.startsWith('https:') ? process.env.SITE_URL : 'https://exemplo.com', publicKey, privateKey }, TTL: 7200, timeout: 10_000 });
        enviados += 1;
      } catch (erro) {
        const { statusCode } = erro as { statusCode?: number };
        if (statusCode === 404 || statusCode === 410) await db.gravar('DELETE FROM push_subscriptions WHERE id = ?', [s.id]);
        else console.error('[lembrete]', statusCode ?? (erro as Error).message.slice(0, 120));
      }
    }
  }
  return enviados;
}

/** Relógio do servidor, ligado na primeira visita. */
export function ligarRelogio() {
  const global = globalThis as { relogioDoMergulho?: NodeJS.Timeout };
  if (global.relogioDoMergulho || !isDatabaseConfigured()) return;
  let ocupado = false;
  global.relogioDoMergulho = setInterval(async () => {
    if (ocupado) return;
    ocupado = true;
    await enviarLembretes().catch((erro) => console.error('[lembrete]', (erro as Error).message));
    ocupado = false;
  }, 60_000);
  global.relogioDoMergulho.unref();
}
