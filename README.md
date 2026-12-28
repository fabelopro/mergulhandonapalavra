# Mergulhando na Palavra — migração para Astro + MySQL (Hostinger)

Pacote de migração do app atual (React + TypeScript, ações de servidor e banco
relacional no ambiente de prototipação) para **Astro com renderização no
servidor (SSR), ilhas React e MySQL**, hospedado no plano **Cloud Professional
da Hostinger** que o Fabio já tem.

> **Estado honesto:** isto é o **esqueleto** da migração — arquitetura, schema
> completo, página pública, página de convite, placeholder do app e rota de
> saúde. O app inteiro **ainda não foi portado**. A seção
> [O que falta portar](#o-que-falta-portar-tela-a-tela) lista o trabalho real,
> tela a tela. Nada aqui faz deploy sozinho e nenhum segredo vai neste pacote.

---

## Continuando o desenvolvimento (handoff)

Este pacote foi feito para continuar em outra ferramenta, sem perder o
contexto das decisões:

- **[HANDOFF.md](HANDOFF.md)** — o documento principal para quem chega
  agora (humano ou agente de código): produto, estado honesto, inventário
  do protótipo a portar, decisões de design inegociáveis, ordem de
  portagem, critérios de aceite, testes, segurança e o que não fazer.
- **[PROMPT-INICIAL.md](PROMPT-INICIAL.md)** — prompts prontos para colar
  no Claude Code ou no Codex, instruindo a ler README + HANDOFF + schema,
  confirmar entendimento, propor o plano da primeira etapa
  (conta/perfil) e só então codar, com build/testes a cada etapa.

Leia o HANDOFF antes de qualquer código. Este README continua sendo a
referência de arquitetura, checklist do hPanel e estratégia de dados.

---

## Arquitetura alvo

```text
Visitante / usuário
        │
        ▼
Hostinger Cloud Professional (app Node gerenciado, SSL, domínio)
        │
        ├── Astro SSR (adapter Node, modo standalone)
        │     ├── /                 página pública (SEO + Open Graph)
        │     ├── /convite/CODIGO   página pública do clube (SEO + Open Graph)
        │     ├── /app              app interativo (ilha React)
        │     └── /api/*            rotas de API (login, leitura, clube, Bíblia…)
        │
        ├── MySQL 8 (utf8mb4)       usuários, livros, missões, clubes, Bíblia, Strong
        │
        └── UPLOAD_DIR persistente  foto de perfil, capas (fora da pasta dist/)
```

Decisões e o porquê:

- **Astro SSR com adapter Node (`@astrojs/node`, standalone).** A Hostinger
  roda apps Node nos planos web/cloud e lista Astro tanto no front quanto no
  back. O processo sobe com `node ./dist/server/entry.mjs` (script `start`).
- **React só onde é interativo.** O app é uma ilha React em `/app`
  (`client:load`), reaproveitando componentes e o design kit v2 do protótipo.
  Páginas públicas são Astro puro: leves, indexáveis e com Open Graph para o
  link do convite abrir bonito no WhatsApp.
- **MySQL via `mysql2` + Drizzle.** Pool preguiçoso em `src/lib/db.ts`, lendo
  `DATABASE_URL`. Drizzle entra para as consultas tipadas das rotas futuras;
  o schema canônico desta fase é `database/schema.sql`.
- **Sessões no servidor.** Cookie `HttpOnly`, `Secure`, `SameSite=Lax`; no
  banco fica só o **hash** do token (`sessions.token_hash`). Senha sempre com
  hash forte e salt (Argon2id/bcrypt/scrypt) — nunca texto puro, nunca
  devolvida ao cliente. Mutações conferem origem (CSRF) e sessão.
- **Uploads persistentes.** Foto de perfil e capas moram em `UPLOAD_DIR`,
  fora de `dist/`, para sobreviver a deploy. Servir por rota própria com
  cache; entrar no backup junto com o banco. Se um dia crescer, trocar por
  armazenamento de objetos sem mudar o schema (`uploads.storage_path`).
- **Marca separada do motor (whitelabel).** Nome, cores e mascote são tokens
  de marca; fluxos e schema são o motor. O **mestre mergulhador** é o
  mascote (guia, celebrações, conquistas). O avatar do usuário é o
  **escafandro ampliado como máscara**: moldura fixa, só a foto dentro do
  vidro muda (`users.avatar_url` + `users.avatar_crop`).

### Design kit v2 (o que a migração preserva)

- Claro: fundo quase branco frio “system”; dark: quase preto frio.
- Azul `#1D4ED8` só em destaque; dourado só em conquista/missão.
- 5 abas (Início, Bíblia, Biblioteca, Clube, Missões); Aprender dentro do Clube.
- Home: “Onde você parou” como **status rápido**; atualizar a leitura abre o detalhe.
- Marcações compactas, sem explicar regra: meta `10/20` ou `20 min`, missão
  `+1`, clube `1/20`, carrossel de clubes **2 em 2**.
- Missão diária `+1`, semana perfeita `10`, nível a cada `50` pontos.
- Bíblia abre onde parou; plano anual vive em Missões.
- Capa real do livro; sem capa, capa tipográfica — nunca bloco de cor.

---

## Mapa de migração: do app atual para o Astro

| Hoje (protótipo) | Na Hostinger (Astro) | Observação |
| --- | --- | --- |
| Telas React + TS | Ilha React em `/app` | Portar componente a componente, mantendo o design kit v2 |
| Ações de servidor | Rotas em `src/pages/api/*` | Mesma regra de negócio, validação e sessão no servidor |
| Banco relacional do protótipo | MySQL 8 (`database/schema.sql`) | Modelo já nasce relacional; migração é tradução, não remodelagem |
| Cadastro mínimo (nome + contato) | `users` com `password_hash` opcional | Conta com e-mail/senha reivindica os dados existentes |
| Convite do clube por código | `/convite/[codigo]` + `clubs.invite_code` | Página pública com Open Graph, sem expor membros |
| Bíblia Livre capítulo a capítulo | `bible_versions/books/verses` + API de capítulo | Servir por capítulo, nunca baixar a Bíblia inteira no aparelho |
| Léxico Strong | `strong_lexicon` + `bible_word_occurrences` | Consulta por palavra/versículo sob demanda |
| Plano anual em Missões | `reading_plan_days` + `user_plan_checks` | Checks por ano, progresso como marcação |
| Foto de perfil e capas | `UPLOAD_DIR` + tabela `uploads` | Redimensionar/comprimir antes de salvar |
| Celebrações e cards | Componentes React + canvas com tokens | Nenhuma cor fora dos tokens, para o whitelabel funcionar |

### Rotas planejadas

```text
/                       pública — movimento, clube, chamada para o app
/convite/[codigo]       pública — convite da turma (Open Graph)
/app                    app interativo (login obrigatório)
/api/health             saúde da app e do banco        ✅ já no esqueleto
/api/auth/*             entrar, sair, configurar conta, trocar senha
/api/me                 perfil, foto no escafandro, meta do dia
/api/books/*            biblioteca, detalhe, registrar página, notas
/api/missions/*         hoje, última missão, objetivos, conquistas
/api/clubs/*            turmas, membros, encontros, posts, convite
/api/learn/*            cursos, eventos, inscrições (dentro do Clube)
/api/bible/*            capítulo, posição, destaques, notas, Strong
/api/plan/*             plano anual e checks
/api/uploads/*          servir foto/capa com cache e permissão
```

---

## Checklist do hPanel da Hostinger

Os rótulos do painel podem variar um pouco; a ordem é esta:

1. **Domínio**: confirme o domínio/subdomínio final do app
   (ex.: `app.seudominio.com.br`) apontando para a hospedagem.
2. **Criar o app Node**: hPanel → **Sites** → **Adicionar site** → **Web app**
   (aplicativo Node.js). Configuração de compilação deste pacote:

   | Campo | Valor |
   |---|---|
   | Configuração predefinida | **Astro** |
   | Branch | **main** |
   | Versão do Node | **24.x** |
   | Tempo de execução | **Node.js** |
   | Diretório raiz | **./** |

   O projeto fica na raiz do repositório (`package.json` na raiz, sem
   subpasta), com `engines.node: 24.x` e `.nvmrc` em `24`.
3. **Criar o banco MySQL**: hPanel → **Bancos de dados** → criar banco e
   usuário próprios para o Mergulhando, com senha forte gerada no painel.
   Guarde nome do banco, usuário e senha **fora** do repositório.
4. **Importar o schema**: phpMyAdmin do banco criado → **Importar** →
   `database/schema.sql`. Confira se as tabelas e os catálogos
   (versões bíblicas e conquistas) entraram.
5. **Variáveis de ambiente**: no app Node, cadastre as de `.env.example`
   com valores reais: `SITE_URL`, `DATABASE_URL`
   (`mysql://USUARIO:SENHA@localhost:3306/NOME_DO_BANCO`), `SESSION_SECRET`
   (longo e aleatório, gerado por você) e `UPLOAD_DIR`. O painel tem um
   assistente de conexão de banco que monta a `DATABASE_URL` do MySQL.
6. **Deploy**: conecte o repositório GitHub/GitLab **ou** envie o ZIP do
   projeto. Comandos esperados: build `npm run build`, início
   `npm run start` (`node ./dist/server/entry.mjs`).
7. **SSL**: ative o certificado gratuito do domínio e force HTTPS.
   Cookie de sessão `Secure` depende disso.
8. **Teste de fumaça**: abra `/`, `/convite/teste`, `/app` e
   `/api/health`. O health deve responder `{"ok":true,"db":"ok"}`.
9. **Backups**: confirme backup automático do plano cobrindo **banco +
   arquivos** (incluindo `UPLOAD_DIR`) e faça um backup manual antes do
   primeiro deploy com dados reais.
10. **Cron (depois)**: se precisar de tarefas agendadas (lembretes, missão
    do dia), use o cron do hPanel chamando uma rota interna protegida —
    processo gerenciado não mantém worker sempre ligado.

> Nenhuma credencial entra neste pacote nem no Git. `.env` fica só no
> servidor/painel; `.env.example` é o molde sem segredos.

---

## Dados: exportação, importação e carga inicial

### Dados atuais do protótipo

1. **Congelar o MVP** antes de exportar (a configuração do usuário do Fabio
   é a última peça antes do congelamento).
2. Exportar cada conjunto em JSON/CSV: usuário, livro e anotações, turmas e
   membros, missões e pontos, posição da Bíblia, destaques/notas, meta.
3. Importar no MySQL com **mapa de IDs** (id antigo → id novo) e conferência
   de contagens antes/depois. Importação idempotente: rodar duas vezes não
   duplica (chaves únicas do schema ajudam).
4. **Senhas não migram por assumption**: se o hash atual não for compatível,
   o usuário define a senha no primeiro acesso (“configurar minha conta”)
   reivindicando os dados pelo e-mail. Nunca importar senha em texto puro.
5. Foto de perfil e capas: copiar os arquivos para `UPLOAD_DIR`, registrar em
   `uploads` e apontar `users.avatar_url` / `user_books.cover_url`.

### Carga inicial da Bíblia e do Strong

- **Bíblia Livre: 31.102 versículos.** Importar de fonte com licença livre,
  em lotes de 500–1.000 linhas por transação, com `INSERT ... ON DUPLICATE
  KEY UPDATE` para poder retomar. Conferir: 66 livros, total de versículos
  por livro e amostragem de capítulos conhecidos.
- **Léxico Strong: 14.197 entradas** (hebraico e grego), mesmo padrão de
  lotes e conferência por contagem e amostragem (`H7225`, `G3056`).
- **ARA, NVI, ARC e NAA: só como opções em licenciamento.** O schema já as
  cadastra com `license_status = 'licensing'` e **nenhum texto** dessas
  traduções entra sem licença. A interface mostra a opção de forma discreta,
  como hoje.
- Plano anual: semear `reading_plan_days` (365 dias) a partir do plano atual.

---

## O que falta portar, tela a tela

Ordem sugerida, cada passo testável no domínio de staging antes do próximo:

1. **Conta e perfil** — entrar/sair, configurar e-mail/senha, foto dentro do
   escafandro com ajuste de enquadramento, reivindicar dados existentes.
2. **Início** — status rápido “Onde você parou”, missão de hoje, carrossel de
   clubes 2 em 2, detalhe do livro com registro pela página onde parou.
3. **Biblioteca** — lista por status (Na fila, Em jornada, Concluído,
   Pausado), ISBN/capa, anotações e compilado ao concluir.
4. **Bíblia** — abre onde parou, capítulo a capítulo, versão discreta,
   destaques/notas, Strong sob demanda.
5. **Clube** — turmas privadas, convite, ocupação `1/20`, encontros, posts;
   **Aprender** dentro do Clube (cursos, eventos, inscrições).
6. **Missões** — Hoje → Última missão → Objetivos → Conquistas, plano anual.
7. **Celebrações** — missão, semana perfeita, nível, livro concluído, com
   card compartilhável usando só tokens de marca.
8. **Público** — landing final, convite com dados reais da turma, imagem
   Open Graph (`public/og.png`, ainda a criar), sitemap/robots.

Fora do esqueleto, de propósito: nenhuma dessas telas está fingida como
pronta. `src/components/AppShell.tsx` é um placeholder que só prova a ilha.

---

## Riscos e limites conhecidos

- **Uploads**: o ponto mais frágil do plano gerenciado. Se `UPLOAD_DIR`
  ficar dentro da pasta do deploy, um redeploy pode apagar fotos e capas.
  Apontar para pasta persistente, incluir no backup e testar redeploy com
  uma foto real antes de abrir para usuários.
- **Recuperação de senha por e-mail** exige caixa SMTP real do domínio
  (variáveis já previstas no `.env.example`) e reputação de envio. Sem isso,
  o MVP fica com troca de senha logado + redefinição manual pelo organizador.
  A tabela `password_resets` já está pronta para quando o SMTP entrar.
- **Backups**: confirmar o que o plano cobre (banco e arquivos, retenção) e
  testar restauração uma vez. Backup não testado é esperança, não backup.
- **Processo gerenciado**: sem worker sempre ligado nem WebSocket de entrada;
  lembretes e tarefas viram cron + rota interna. Requisições longas têm
  limite — importações grandes rodam em lotes, fora do caminho do usuário.
- **Licenças bíblicas**: ARA/NVI/ARC/NAA só com licença formal. Até lá, são
  opções em licenciamento, sem texto.
- **Whitelabel**: manter cores, nome e mascote em tokens/configuração desde o
  primeiro porte; cor hardcoded em canvas ou componente quebra a troca de marca.
- **Fuso e datas**: banco em UTC; “hoje” da missão/meta calculado em
  `America/Sao_Paulo` na aplicação (`reading_logs.logged_on` já é o dia local).

---

## Rodando o esqueleto localmente

```bash
npm install
cp .env.example .env   # ajuste DATABASE_URL se tiver MySQL local; sem ela, o health reporta not_configured
npm run dev            # http://localhost:4321
npm run build          # gera dist/ (cliente + servidor)
npm run start          # node ./dist/server/entry.mjs
```

Verificação rápida: `/` (pública), `/app` (ilha React), `/convite/teste`
(convite placeholder) e `/api/health` (JSON de saúde).

## Estrutura deste pacote

```text
mergulhando-astro/
├── README.md                  este documento
├── HANDOFF.md                 produto, decisões, inventário e ordem de portagem
├── PROMPT-INICIAL.md          prompts prontos para Claude Code e Codex
├── database/schema.sql        schema MySQL 8 completo + seed de catálogos
├── package.json               Astro 5, adapter Node, React, mysql2, Drizzle
├── astro.config.mjs           SSR standalone, SITE_URL por ambiente
├── .env.example               molde de variáveis, sem segredos
├── public/                    (og.png entra aqui na fase pública)
└── src/
    ├── components/AppShell.tsx    placeholder honesto da ilha do app
    ├── lib/db.ts                  pool mysql2 + Drizzle via DATABASE_URL
    └── pages/
        ├── index.astro            página pública (SEO/Open Graph)
        ├── app/index.astro        app interativo (ilha React)
        ├── convite/[codigo].astro convite público do clube
        └── api/health.ts          saúde da app e do banco
```
