# Mergulhando na Palavra

App de leitura: livros, Bíblia, clube, cursos e missões, com painel para a liderança.
Astro 7 (SSR), React em ilhas e MySQL 8 ou MariaDB. Node 24.

## Perfis

| Perfil | Onde entra | O que alcança |
| --- | --- | --- |
| Master | `/painel` | Tudo: números, pessoas, igrejas, clubes, eventos (cursos inclusos), banners, lojinha e mensagens |
| Moderador (líder ou secretaria) | `/painel` | Só alunos, cursos, clubes e eventos das igrejas da região dele |
| Aluno | `/app` | Só os próprios dados |

As permissões são conferidas no servidor (`src/server/painel.ts` e `src/server/aluno.ts`).
A liderança vê progresso, nunca os objetivos, as anotações, as reflexões
nem as marcações na Bíblia.

## Configurar na hospedagem

1. Crie um banco MySQL vazio. O app cria as tabelas sozinho.
2. Cadastre as variáveis de `.env.example` no painel do app e publique de novo.
3. Abra `/primeiro-acesso`, crie a conta master e apague o `SETUP_CODE`.

`/api/health` mostra se o banco está ligado e o que falta. Sem `DATABASE_URL`,
o app roda em demonstração, com dados só no aparelho.

A busca de livros usa BrasilAPI (CBL) e Open Library, sem chave. `GOOGLE_BOOKS_KEY`
é opcional e traz mais capas. `/api/health?livros=1` testa o acesso às bases.

Com `SMTP_USER` e `SMTP_PASS`, o app envia "Esqueci minha senha" e a confirmação de
e-mail. Os links usam `SITE_URL`.

O lembrete diário é uma notificação do navegador. As chaves nascem sozinhas no banco e
o envio roda dentro do próprio app, de minuto em minuto, enquanto ele estiver no ar.

## Rodar no computador

```bash
npm ci
cp .env.example .env   # preencha
npm run dev
```

## Estrutura

- `src/components`: telas do aluno (`AppShell`), painel (`Painel`) e contas (`Conta`)
- `src/server`: contas, permissões e ações de cada perfil
- `src/lib/pontos.ts`: regras de pontos, níveis e sequência, num lugar só
- `src/pages`: páginas e rotas de API
- `database/schema.sql`: tabelas. Mudou? Aumente `SCHEMA_VERSION` em `src/lib/db.ts` com migração aditiva
- `public/biblia`: Bíblia Livre por livro (CC BY 3.0 BR)
- `src/dados`: palavras do original (STEPBible.org, CC BY 4.0). Veja `src/dados/LEIA-ME.md`

Nenhuma credencial ou dado pessoal entra neste repositório.
