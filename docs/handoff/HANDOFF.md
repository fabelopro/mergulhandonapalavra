# HANDOFF — Mergulhando na Palavra

Documento para um agente de código (Claude Code, Codex ou equivalente) que
nunca viu a conversa de origem. Leia este arquivo, o `README.md` e
`database/schema.sql` antes de escrever qualquer código. As decisões aqui
foram aprovadas pelo Fabio, dono do produto e product designer. Não as
reabra sem perguntar.

## 1. O que é o produto

O **Mergulhando na Palavra** é um movimento cristão que ajuda pessoas a
buscarem a Deus através da Palavra e de estudos. Este app é a primeira
aplicação do movimento: um app de leitura em que o núcleo é acompanhar a
leitura de livros (onde parou, meta do dia, anotações), somado a clube de
leitura privado, missões diárias, cursos, eventos e a Bíblia com estudo
(Strong).

Depois do Mergulhando, o mesmo motor deve virar um produto **whitelabel**
para vender a outras igrejas/movimentos. Por isso, desde o primeiro porte:

- Nome, cores, mascote e textos de marca ficam em tokens/configuração,
  separados dos fluxos e do schema.
- Nenhuma cor hardcoded fora dos tokens — inclusive em canvas de cards
  compartilháveis. Cor fora do token quebra a troca de marca.
- Nada de regra de negócio acoplada ao nome "Mergulhando".

### Hospedagem e stack alvo

- **Hostinger Cloud Professional** (plano que o Fabio já tem), app Node
  gerenciado no hPanel, domínio e SSL do próprio plano. Sem VPS nesta fase.
- **Astro com SSR** (adapter Node, modo standalone), **React em ilhas**
  apenas onde é interativo (o app em `/app`), páginas públicas em Astro
  puro para SEO e Open Graph (o link de convite precisa abrir bonito no
  WhatsApp).
- **MySQL 8 (utf8mb4)** via `mysql2` + Drizzle, `DATABASE_URL` por
  variável de ambiente. Schema canônico: `database/schema.sql`.
- Sessões no servidor, uploads em pasta persistente fora de `dist/`.
  Detalhes de arquitetura, rotas planejadas e checklist do hPanel estão no
  `README.md` — este HANDOFF não os repete, só os complementa.

## 2. Estado atual, sem maquiagem

- Existe um **protótipo funcional completo** em outro ambiente
  (React + TypeScript, ações de servidor e banco relacional). Ele é a
  referência de comportamento e visual, mas o código dele **não está neste
  pacote** e não deve ser presumido acessível.
- Neste pacote há: **esqueleto Astro que compila e sobe**, página pública
  no design kit v2, `/app` como placeholder honesto da ilha React,
  `/convite/[codigo]` placeholder, rota `/api/health`, pool MySQL
  preguiçoso em `src/lib/db.ts` e **schema MySQL com 32 tabelas**.
- **Nenhuma tela do app foi portada ainda.** `src/components/AppShell.tsx`
  só prova a ilha; não é a home.
- O schema **não foi executado contra um MySQL real**. Validar na primeira
  importação (phpMyAdmin ou cliente local) e corrigir o que o MySQL
  apontar, registrando a correção no arquivo.
- Não há credenciais, `.env` real nem foto pessoal do Fabio neste pacote,
  de propósito. Variáveis são cadastradas no painel/servidor a partir de
  `.env.example`.
- Dados reais do protótipo (usuário, livro, turmas, missões, Bíblia,
  Strong) ainda serão exportados e importados seguindo a estratégia do
  README. Não invente dados de exemplo como se fossem reais; seed é só de
  catálogos (versões bíblicas e conquistas) e da carga bíblica licenciada.

## 3. Inventário do protótipo a portar

Tudo abaixo já existe e funciona no protótipo. Portar é traduzir
comportamento, não reinventar produto.

### Conta e perfil

- Cadastro mínimo na origem (nome + um contato); evolução para **conta com
  e-mail e senha**: senha só com hash forte e salt, sessão persistente e
  revogável ao sair, entrar de novo volta para os mesmos dados.
- Configurar e-mail/senha **reivindica os dados existentes** do usuário
  (livro, anotações, turmas, missões, pontos, posição da Bíblia) sem
  perder nada.
- Perfil: nome, e-mail, senha com confirmação e mostrar/ocultar, foto de
  perfil dentro do **escafandro ampliado** (ver seção 4), com trocar,
  remover, arrastar e zoom para enquadrar o rosto no vidro. Sem foto,
  iniciais dentro do vidro — nunca bloco de cor vazia.
- Erros de login genéricos e curtos ("E-mail ou senha não conferem"), sem
  revelar qual dos dois falhou. Alterar senha pede a senha atual.

### Home (Início)

- Cabeçalho com avatar do usuário no escafandro, saudação, data, nível e
  pontos uma única vez.
- **"Onde você parou" é status rápido, não área de trabalho:** capa do
  livro, título, autor, **uma** marcação de página (ex.: `50/217`) e a
  barra de progresso. Só isso. Ao optar por continuar a leitura, abre o
  detalhe onde a leitura é atualizada.
- Missão de hoje visível sem rolar, com ação sutil de concluir.
- Clubes do usuário: 1 clube = card único; 2 ou mais = **carrossel de
  cards, 2 em 2**, com deslize no mobile e setas/indicadores no desktop.
- **Não existe bloco "Seu ritmo"** na home. Ele foi removido por repetir
  cabeçalho, missão e meta. Não o recrie.

### Biblioteca e livro

- Livros com busca por **ISBN** (digitar ou escanear), envio de **foto da
  capa**, título/autor vindos do registro, sem configurar cor de capa.
- Status próprios do produto: **Na fila, Em jornada, Concluído, Pausado**.
- Detalhe do livro: capa real, progresso, **registro pela página onde
  parou** (campo pré-preenchido, atalhos `+5 +10 +15 +20`, minutos
  opcionais), meta do dia uma única vez, anotações.
- **Anotações por livro** que se acumulam; ao concluir o livro, o app gera
  um **compilado** das anotações.
- Progresso de leitura é sempre registrado pela página onde o usuário
  parou. É esse registro que alimenta progresso do livro e meta em páginas.

### Meta, missões, pontos e conquistas

- Meta diária configurável: o usuário escolhe **páginas ou minutos** e o
  valor. Meta em páginas mostra progresso como **`10/20`**; meta em minutos
  mostra só **`20 min`**.
- **Missão diária** de versículo: **`+1`** ponto por dia. **Semana
  perfeita** (7/7) vale **10** pontos. **Nível a cada 50** pontos.
- Página de Missões nesta ordem exata:
  1. **Hoje** — missão atual, referência e estado (pendente ou feita).
  2. **Última missão** — a anterior mais recente, com data e estado
     inequívoco: "Feita · +1" ou "Não feita".
  3. **Objetivos** — o que está em andamento: meta do dia, semana (`3/7`),
     plano anual, nível rumo ao próximo. Cada um com uma marcação e barra
     quando fizer sentido.
  4. **Conquistas** — marcos já desbloqueados (permanentes, dourado, com
     data quando houver) e próximas bloqueadas com progresso compacto.
- **Plano anual de leitura vive em Missões**, não na aba Bíblia.
- **Celebrações** ao concluir missão, semana perfeita, subida de nível,
  livro concluído e marcos de sequência, com efeito visual e **card
  compartilhável** (WhatsApp/Instagram, download ou cópia), usando só
  tokens de marca.

### Clube e Aprender

- **Clube de leitura privado**: turmas só com cadastrados, entrada por
  **link/código de convite**, limite de participantes com ocupação como
  marcação (**`1/20`** — isso já diz quantas vagas faltam, não explique).
- Turma com membros (avatar no escafandro), encontros, posts/comentários.
- **Aprender dentro do Clube**: cursos, eventos e inscrições vivem na aba
  Clube. Não existe aba Aprender separada.
- Página pública de convite (`/convite/[codigo]`) com Open Graph, sem
  expor membros nem dados privados da turma.

### Bíblia e Strong

- Aba Bíblia **abre direto no texto, onde o usuário parou** — quem entra
  quer ler, não configurar. Escolha de tradução discreta.
- **Bíblia Livre completa** (31.102 versículos), servida capítulo a
  capítulo. Nunca baixar a Bíblia inteira no aparelho.
- **ARA, NVI, ARC e NAA apenas como opções em licenciamento**, sem nenhum
  texto dessas traduções enquanto não houver licença formal. Não pirateie
  texto bíblico de tradução protegida, nem "temporariamente".
- **Strong hebraico/grego** (14.197 entradas): consulta por
  palavra/versículo sob demanda, leve para o aparelho.
- Destaques e notas bíblicas, posição de leitura persistida.

## 4. Decisões de design inegociáveis

O Fabio é product designer e corrigiu cada item abaixo pessoalmente.
Trate como especificação, não como sugestão.

### Identidade e cores

- Identidade "biblioteca submersa", já aprovada, com o **design kit v2**.
- Fundo claro: **quase branco frio "system"**. Nada de fundo papel quente
  — foi testado e rejeitado.
- Dark mode parte do **quase preto frio**, com contrastes pensados a
  partir dele. Claro e dark são cidadãos de primeira classe; testar os
  dois em toda tela.
- Azul **`#1D4ED8`** só em destaque, com **um bloco herói azul por tela**;
  o resto é claro, para amplitude e clareza nos detalhes.
- Dourado **`#E8B84B`** só para conquista e missão. Se tudo é dourado,
  nada é conquista.
- Tokens semânticos completos (cor por função, espaçamento em grade de
  4px, raios nomeados, elevação, movimento, ícones 16/20/24, toque
  mínimo **44px**). Componentes únicos numa fonte só — nada de botão,
  card, badge, campo ou sheet reinventado por tela, e nada duplicado
  entre app e Bíblia.

### Tipografia e marcações

- **Figtree** na interface, **Newsreader** em títulos e versículos.
- Escala tipográfica **enxuta**, poucos papéis. A variedade grande foi
  rejeitada. Título sempre acima do metadado; página, data e ponto nunca
  aparecem maiores ou mais altos que o livro que descrevem.
- Informação numérica vira **marcação compacta**: `1/12`, `+1`, `10/20`,
  `1/20`, `50/217`, `3/7`. Números tabulares.

### Comunicação textual

- **A interface mostra a aplicação, nunca explica a regra.** Nada de
  "vale 1 ponto", "restam 19 vagas", "meta de 20 páginas por dia" como
  texto explicativo. A marcação basta: `+1`, `1/20`, `10/20`, `20 min`.
- Linguagem natural, prática e rápida em **pt-BR**, como uma pessoa
  falaria: "Onde você parou", "Li hoje". Nada formal ou engessado.
- **Nada duplicado na tela**: nível, progresso, título e meta aparecem uma
  vez por tela. Se um número aparece duas vezes, um deles está errado.
- **"Li hoje" é sutil**: ação discreta (texto/ícone ou contorno leve),
  nunca botão sólido pesado competindo com o versículo.

### Composição

- **Home B: a leitura manda.** "Onde você parou" é o único herói azul,
  missão de hoje visível sem rolar, clube em card claro com faixa azul.
- **5 abas**: Início, Bíblia, Biblioteca, Clube, Missões. Aprender dentro
  do Clube. Rótulos legíveis e toque de 44px.
- **Densidade arejada**, respiro generoso.
- **Capa real do livro** onde houver livro. Sem capa cadastrada, capa
  tipográfica bem desenhada com título legível e autor/sobrenome — nunca
  bloco de cor vazia, nunca inicial solta, nunca título truncado no meio
  da palavra.
- Cara de **product designer**, não de app de IA: diferenciação clara
  entre blocos e prioridades, hierarquia coerente, sem decoração genérica.

### Mascote × foto do usuário

- O mergulhador atual é o **mascote, o "mestre mergulhador"**: guia da
  marca, celebrações, conquistas, estados vazios e cards. Acolhedor,
  latinizado, adequado a ministério de igreja — nada de robô escuro de
  olhos brilhantes. Ele **não** é substituído pela foto do usuário.
- O avatar do usuário é o **escafandro ampliado como máscara**: capacete
  de mergulho antigo, grande, azul com detalhes dourados/metálicos,
  moldura sempre igual; **só a foto dentro do vidro muda** de usuário para
  usuário. Legível mesmo a 44px, reflexo de vidro sutil sem esconder o
  rosto, selo de nível onde já existe.
- Participantes do clube usam o mesmo escafandro, com foto ou iniciais.

### Referência externa

- O app **Cabeceira** é referência de estrutura apenas. **Nunca copie**
  layout, nomes, status ou linguagem dele. Os status e a voz do
  Mergulhando já são próprios; mantenha assim.

## 5. Ordem de portagem e critérios de aceite

Uma etapa por vez, cada uma testável antes da próxima. Não avance com a
etapa anterior quebrada.

1. **Conta e perfil**
   - Aceite: configurar e-mail/senha, sair e entrar de novo nos mesmos
     dados; foto sobe, enquadra no escafandro (arrastar/zoom), persiste;
     senha nunca aparece em texto puro em lugar nenhum; convite do clube
     continua funcionando para quem não tem conta.
2. **Início**
   - Aceite: status rápido sem repetição; continuar abre o detalhe e
     registrar a página atualiza livro, meta e home; missão de hoje
     conclui e soma `+1` uma única vez; carrossel de clubes 2 em 2 com
     0, 1 e 2+ clubes; sem bloco "Seu ritmo".
3. **Biblioteca**
   - Aceite: ISBN cadastra com título/autor/capa; foto de capa sobe e
     persiste após redeploy; status próprios; anotações acumulam e o
     compilado aparece ao concluir.
4. **Bíblia**
   - Aceite: abre onde parou; capítulo carrega rápido e leve; Bíblia
     Livre completa conferida por contagem; ARA/NVI/ARC/NAA sem texto;
     Strong responde por palavra/versículo; destaques e notas persistem.
5. **Clube e Aprender**
   - Aceite: turma privada só entra por convite; ocupação `1/20` correta
     e limite respeitado; página pública de convite sem vazar membros;
     cursos/eventos/inscrições dentro do Clube.
6. **Missões**
   - Aceite: Hoje, Última missão, Objetivos e Conquistas distintos e sem
     número repetido entre seções; semana perfeita credita 10 uma única
     vez; plano anual com checks por ano; nível sobe a cada 50.
7. **Celebrações**
   - Aceite: cada marco celebra uma vez, com card compartilhável gerado
     só com tokens de marca, legível em claro e dark.
8. **Público e lançamento**
   - Aceite: landing final, convite com dados reais, `public/og.png`,
     sitemap/robots, SSL forçado, backup testado com restauração.

## 6. Checklist de testes

Rodar a cada etapa, não só no fim:

- [ ] `npm run build` limpo e servidor standalone sobe.
- [ ] `/api/health` responde com banco conectado.
- [ ] Login: entrar, sair, senha errada, sessão expirada/revogada,
      trocar senha pedindo a atual.
- [ ] Convite: link abre público, cadastro mínimo entra na turma, limite
      de vagas barra sem mensagem confusa.
- [ ] Registro de leitura: página onde parou atualiza livro, meta
      `10/20` ou `20 min` e home; registrar duas vezes não duplica ponto.
- [ ] Missão: concluir soma `+1` uma vez; última missão mostra estado
      certo no dia seguinte; semana 7/7 credita 10 uma vez.
- [ ] Clube: carrossel 2 em 2, ocupação `1/20`, posts/encontros, Aprender.
- [ ] Bíblia/Strong: abrir onde parou, trocar capítulo, buscar Strong,
      destaque/nota persistem, nenhuma tradução protegida com texto.
- [ ] Claro e dark, mobile e desktop, toque de 44px, foco visível,
      `prefers-reduced-motion` respeitado.
- [ ] Uploads sobrevivem a redeploy; backup cobre banco + arquivos e a
      restauração foi testada.
- [ ] Nenhum número, título ou meta duplicado em nenhuma tela.
- [ ] Nenhum texto explicando regra onde uma marcação resolve.

## 7. Segurança

- Senha só com **hash forte e salt** (Argon2id, bcrypt ou scrypt). Nunca
  texto puro, nunca devolvida ao cliente, nunca em log.
- Sessão com cookie `HttpOnly`, `Secure`, `SameSite=Lax`; no banco, só o
  hash do token; sair revoga a sessão no servidor.
- Mutações conferem sessão e origem (CSRF). Toda rota de API valida
  entrada e permissão no servidor — esconder botão não é segurança.
- Uploads: validar tipo e tamanho, redimensionar/comprimir, servir por
  rota própria com permissão e cache. Pasta persistente fora de `dist/`,
  incluída no backup.
- Segredos só em variável de ambiente do painel/servidor. Nada de
  credencial em código, commit, ZIP ou chat.
- **Recuperação de senha por e-mail** depende de SMTP real do domínio
  (variáveis previstas no `.env.example`, tabela `password_resets` pronta).
  Sem SMTP, o MVP fica com troca de senha logado e redefinição manual pelo
  organizador — e a tela de entrada avisa isso com honestidade.
- **Backups** de banco e arquivos, com restauração testada antes de abrir
  para usuários reais.
- Fuso: banco em UTC; "hoje" de missão e meta calculado em
  `America/Sao_Paulo`.

## 8. O que NÃO fazer

- Não reabrir decisão de design da seção 4 sem perguntar ao Fabio.
- Não copiar o Cabeceira (layout, nomes, status, linguagem).
- Não incluir texto de ARA, NVI, ARC ou NAA sem licença formal.
- Não transformar a home em área de trabalho nem recriar "Seu ritmo".
- Não explicar regra em texto onde cabe marcação (`+1`, `1/20`, `10/20`).
- Não duplicar informação na tela para "deixar claro".
- Não usar fundo papel quente, dourado fora de conquista/missão, nem azul
  em mais de um herói por tela.
- Não substituir o mestre mergulhador pela foto do usuário, nem usar a
  foto do usuário fora do vidro do escafandro.
- Não fingir tela pronta com placeholder sem avisar. Placeholder honesto
  e nomeado, como o `AppShell.tsx` atual, é aceitável; maquiagem, não.
- Não fazer deploy, criar banco ou mexer em DNS sem o Fabio no painel.
  Credencial nenhuma passa por chat, commit ou ZIP.
- Não apagar nem migrar destrutivamente dado existente. Importação é
  aditiva, idempotente e com conferência de contagens.
