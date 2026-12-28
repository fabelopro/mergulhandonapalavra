import { existsSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import react from '@astrojs/react';

// Local: lê o .env. Na Hostinger, as variáveis do painel têm prioridade.
if (existsSync('.env')) process.loadEnvFile('.env');

// SITE_URL deve ser o domínio final (ex.: https://app.seudominio.com.br).
// Sem ela, o build local usa localhost apenas para gerar URLs absolutas de teste.
const site = process.env.SITE_URL || 'http://localhost:4321';

export default defineConfig({
  site,
  output: 'server',
  adapter: node({
    mode: 'standalone',
  }),
  integrations: [react()],
  server: {
    host: true,
    port: 3000,
  },
});
