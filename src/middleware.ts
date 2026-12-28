import { defineMiddleware } from 'astro:middleware';
import { ligarRelogio } from './server/lembretes';

export const onRequest = defineMiddleware((contexto, seguir) => {
  if (!contexto.isPrerendered) ligarRelogio();
  return seguir();
});
