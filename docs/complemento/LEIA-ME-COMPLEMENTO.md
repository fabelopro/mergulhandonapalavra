# Complemento do Mergulhando na Palavra — resposta à revisão

Este pacote complementa o `mergulhando-astro.zip` (esqueleto Astro + schema
MySQL + HANDOFF). Ele existe porque a revisão do pacote anterior apontou,
com razão, o que não veio: telas do app, dados do Fabio, Bíblia/Strong e
assets de marca — além de seis pontos de atenção técnicos.

## O que este pacote entrega

| Pasta | Conteúdo |
|---|---|
| `dados/fabio-export.json` | Dados atuais do protótipo (livro, notas, clubes, missões, pontos, metas, catálogo de conquistas), sem e-mail, sem senha/hash, sem códigos de convite e sem foto. |
| `telas/ESPECIFICACAO-DE-TELAS.md` | Especificação tela a tela do que portar, com estados vazios, ações de servidor equivalentes, regras e critérios de aceite. |
| `biblia-strong/FONTES-E-CARGA.md` | Fontes verificáveis e licenças da Bíblia Livre e do léxico Strong, formato de seed e importação idempotente em lotes. |
| `marca/MARCA-E-ASSETS.md` + `marca/og.png` | Especificação do mascote, do escafandro-máscara, fontes, tokens e imagem de compartilhamento 1200×630 (incluída, gerada por código, sem foto pessoal). |
| `decisoes/DECISOES-PARA-O-FABIO.md` | Decisões que só o Fabio toma, cada uma com recomendação. |

## O que continua sendo trabalho de portagem

Nada aqui é código de tela pronto. Continuam por fazer, na ordem do HANDOFF:
conta/perfil, Início, Biblioteca, Bíblia, Clube/Aprender, Missões,
celebrações, página pública/convite finais e lançamento. Este complemento
dá a especificação, os dados e as fontes para esse trabalho — não o substitui.
O mascote e o escafandro também não vêm como arquivo final: vêm especificados
para serem produzidos/ajustados no projeto (ver `marca/MARCA-E-ASSETS.md`).

## Respostas aos seis pontos de atenção

### 1. MySQL 8 e autenticação (`caching_sha2_password`)

O projeto já usa `mysql2`, que suporta `caching_sha2_password` nativamente.
Se a conexão falhou no MySQL 8 e funcionou no MariaDB, investigue nesta ordem:

1. **Driver e lockfile**: confirme que não há o pacote legado `mysql` no
   `package-lock.json` (nem como dependência transitiva) e que `mysql2` está
   atualizado (`npm ls mysql mysql2`). O erro clássico
   `ER_NOT_SUPPORTED_AUTH_MODE` é do driver antigo, não da credencial.
2. **Canal seguro / troca de chave RSA**: `caching_sha2_password` exige TLS ou
   troca de chave RSA no primeiro handshake. Em conexão local (localhost/socket)
   costuma funcionar; em conexão remota sem TLS, habilite SSL no pool ou
   `getServerPublicKey` conforme a documentação do `mysql2` — nunca desative a
   verificação de certificado em produção sem registrar o porquê.
3. **Usuário e host corretos**: na Hostinger, o usuário do banco é criado no
   hPanel com prefixo da conta e host normalmente `localhost` para app no mesmo
   plano. Confira `SELECT user, host, plugin FROM mysql.user;` quando tiver
   acesso, e monte a `DATABASE_URL` a partir dos dados do painel — não de
   memória.
4. **Não rebaixe para `mysql_native_password` como solução definitiva.** Ele é
   depreciado, vem desligado no MySQL 8.4 e foi removido no 9.0. Só serve como
   ponte temporária em MySQL 8.0, com senha longa nova, e com data para sair.
   A correção certa é driver atualizado + TLS/RSA.
5. **Teste isolado antes de culpar o app**: um script mínimo de conexão com o
   mesmo `mysql2` e a mesma `DATABASE_URL`, fora do Astro, separa problema de
   banco de problema de framework.

### 2. `.env` não lido

Correto: o esqueleto lê `process.env.DATABASE_URL` e não carrega arquivo
`.env` sozinho em produção. Correção recomendada:

- **Desenvolvimento local**: carregue o `.env` explicitamente — Node 20.6+
  tem `--env-file=.env` nativo (`node --env-file=.env ./dist/server/entry.mjs`),
  ou use o carregamento de `.env` do próprio Astro/Vite em `astro dev`,
  acessando via `import.meta.env` no servidor. Escolha **um** caminho e
  documente no README; dois caminhos geram "funciona na minha máquina".
- **Hostinger/produção**: variáveis cadastradas no painel do app Node
  (hPanel), que as injeta no processo. `.env` real nunca vai para o ZIP, para
  o Git nem para o servidor por upload manual.
- Mantenha `.env.example` como contrato: toda variável nova entra nele, sem
  valor real, no mesmo commit em que passa a ser lida.
- Valide na subida: se variável obrigatória faltar, o servidor deve falhar
  com mensagem clara (nome da variável, nunca o valor), em vez de quebrar na
  primeira requisição.

### 3. Dependências com alertas de segurança

Atualizar agora, enquanto o projeto é pequeno — concordo integralmente:

1. `npm audit` para listar; `npm outdated` para ver o tamanho do salto.
2. Atualize Astro e integrações (`@astrojs/node`, `@astrojs/react`) para a
   linha mais recente compatível, leia o changelog de breaking changes e rode
   build + `/api/health` + páginas públicas depois de cada salto maior.
3. Trave o resultado no `package-lock.json` commitado; deploy usa
   `npm ci`, nunca `npm install` solto em produção.
4. Reative a rotina: `npm audit` a cada etapa de portagem e antes do
   lançamento. Alerta crítico em framework SSR é bloqueador de lançamento.

### 4. Recuperação de conta só por e-mail

Concordo: e-mail transacional entra **na etapa 1 (conta/perfil)**, não depois.

- Cadastro e troca de e-mail pedem **confirmação por link** enviado ao
  endereço; conta não confirmada não recupera senha nem reivindica dados.
- Recuperação: token aleatório de uso único, guardado só como hash, validade
  curta (30–60 min), resposta genérica ("se o e-mail existir, enviamos o
  link") para não revelar quais e-mails têm conta.
- Troca de senha logado continua pedindo a senha atual; recuperação por
  e-mail revoga as outras sessões.
- Provedor de envio é decisão do Fabio (ver `decisoes/`), mas a interface de
  envio (função única `sendMail`) nasce já na etapa 1, com provedor trocável
  por variável de ambiente. SPF/DKIM/DMARC do domínio configurados antes do
  primeiro usuário real, senão o link de recuperação cai em spam.

### 5. Conquistas repetíveis

O schema atual tem `UNIQUE (user_id, achievement_id)` em
`user_achievements` e chave de referência única no `points_ledger` — ou seja,
"semana perfeita" e "subiu de nível" só registram a primeira vez. Correção:

- Adicione coluna de **ocorrência/período** (ex.: `occurrence_key VARCHAR(40)`:
  `2026-W52` para semana perfeita, `nivel-3` para subida de nível, data para
  marcos diários) e troque a unicidade para
  `UNIQUE (user_id, achievement_id, occurrence_key)`.
- No `points_ledger`, a unicidade passa a incluir a mesma ocorrência:
  `UNIQUE (user_id, source, ref_type, ref_id, occurrence_key)` — é isso que
  impede creditar a mesma semana duas vezes sem impedir a semana seguinte.
- Conquistas únicas (primeiro livro, primeira missão) usam
  `occurrence_key = 'unica'` e continuam acontecendo uma vez só.
- A tela de Conquistas mostra a mais recente com data e, quando fizer
  sentido, a contagem (`3×`) — marcação compacta, sem texto explicativo.
- Migração aditiva: coluna nova com padrão `'unica'`, troca de índice, sem
  apagar registro existente.

### 6. Whitelabel: separação entre igrejas — decisão tomada

**Decisão do Fabio em 2026-12-28: um sistema só, multi-tenant, com várias
igrejas dentro** — não uma instalação por igreja. `tenant_id` desde o
início, porque adiar sai caro: toda tabela, consulta e permissão passaria a
precisar de revisão.

- Tabela `tenants` (igreja/movimento): nome, slug/subdomínio, tokens de marca
  (cores, logo, mascote), status do plano.
- `tenant_id` em tudo que é dado de usuário/comunidade: usuários (ou tabela
  de vínculo usuário↔tenant, se a mesma pessoa puder estar em duas igrejas),
  clubes, cursos, eventos, posts, missões do tenant. Toda consulta filtra por
  tenant no servidor — nunca confie em filtro vindo do cliente.
- **Compartilhado entre tenants**: Bíblia Livre, Strong, plano anual e
  catálogo de conquistas. Não duplique 31 mil versículos por igreja.
- **Isolado por tenant**: pessoas, clubes, encontros, posts, inscrições,
  uploads. Upload em pasta por tenant, servido por rota com permissão.
- Marca por subdomínio (`igreja.dominio`) resolvida no servidor; tokens de
  cor/nome/mascote vêm do tenant, sem cor hardcoded — é o que o design kit v2
  já prepara.
- O Mergulhando é o **tenant 1**, não um caso especial no código.
- **Instalação por igreja** (uma cópia do sistema e um banco por cliente) só
  como opção enterprise futura, para quem exigir isolamento físico — com
  preço que pague o custo de manter N instalações atualizadas.

Registrado também em `decisoes/DECISOES-PARA-O-FABIO.md` como decisão
tomada em 2026-12-28. O schema nasce com `tenant_id` mesmo se o primeiro
lançamento for só o Mergulhando: coluna presente e pouco usada custa pouco;
coluna ausente custa uma migração em todas as tabelas com dados reais dentro.
