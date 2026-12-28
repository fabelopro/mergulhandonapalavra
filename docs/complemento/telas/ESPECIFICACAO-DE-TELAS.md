# Especificação de telas — o que portar do protótipo

Referência de comportamento: protótipo funcional do Mergulhando na Palavra.
Este documento descreve **o que cada tela faz**, para o porte em Astro +
React (ilhas) + MySQL. As decisões de design do HANDOFF (design kit v2)
valem integralmente e não são repetidas em detalhe aqui; os pontos que mais
costumam se perder no porte estão reforçados na seção final.

## Ações de servidor do protótipo (equivalentes a criar)

No protótipo, a interface chama ações de servidor nomeadas. No porte, cada
uma vira rota `/api/*` (ou action equivalente) com sessão, validação e
permissão conferidas no servidor. Mantenha os nomes como referência de
contrato, mesmo que a rota final seja REST:

- Estado e conta: `getstate`, `login`, `logout`, `setpassword`,
  `updateprofile`, `uploadprofilephoto`, `updatephotoframing`.
- Leitura: `logreadingatpage` (registra a página onde parou),
  `setgoals` (meta páginas/minutos, livros/ano, lembrete), `lookupisbn`,
  `uploadcover`, `setbookcover`.
- Missões: `completedailymission`.
- Clube: `joinclubwithinvite` (+ criar/editar turma, encontros, posts,
  comentários e inscrições em cursos/eventos conforme as telas abaixo).
- Bíblia e estudo: `getbiblechapter`, `searchbible`, `searchstrong`,
  `getstrongentry`, `getbibleplan` (+ posição, destaques e notas bíblicas).

Regras transversais de todas as ações: resposta sem senha/hash/token;
erro genérico onde revelar detalhe ajuda invasor; mutação idempotente onde
duplo toque é provável (missão, registro de leitura, entrada em clube);
"hoje" calculado em `America/Sao_Paulo` com banco em UTC.

## 1. Conta, login e perfil (escafandro)

- **Entrada**: e-mail + senha; erro único e curto ("E-mail ou senha não
  conferem"). Link "Esqueci minha senha" desde a etapa 1, com envio real de
  e-mail (ver LEIA-ME, ponto 4). Cadastro mínimo: nome + e-mail + senha, com
  confirmação de e-mail por link.
- **Reivindicar dados**: quem já tinha dados no protótipo (caso do Fabio)
  define e-mail/senha no novo app e os dados importados de
  `dados/fabio-export.json` passam a ser da conta, sem perda.
- **Meu perfil** (tocar no avatar): nome, e-mail (troca pede confirmação no
  novo endereço), senha com confirmação, mostrar/ocultar e senha atual para
  trocar; sair da conta revoga a sessão.
- **Foto no escafandro**: avatar é o capacete de mergulho antigo ampliado,
  moldura fixa azul com detalhes dourados/metálicos; só a foto muda dentro do
  vidro. Trocar/remover foto, arrastar e zoom para enquadrar o rosto no
  vidro, reflexo sutil sem esconder o rosto, legível a 44px, selo de nível
  onde já existe. Sem foto: iniciais dentro do vidro — nunca bloco de cor.
- **Estados vazios**: sem foto (iniciais), e-mail não confirmado (aviso curto
  com reenvio), sessão expirada (volta à entrada sem perder o caminho).
- Aceite: entrar/sair/entrar nos mesmos dados; foto persiste após redeploy;
  recuperação por e-mail funciona de ponta a ponta; convite de clube continua
  funcionando para quem ainda não tem conta.

## 2. Início (status rápido)

- Cabeçalho: avatar no escafandro, saudação, data, nível e pontos **uma vez**.
- **"Onde você parou" é status rápido, não área de trabalho**: capa real do
  livro, título, autor, uma marcação (`50/217`) e barra de progresso. Nada de
  percentual, meta, trecho de nota, campos de página/minutos ou atalhos aqui
  — tudo isso vive no detalhe do livro. Botão **Continuar leitura** abre o
  detalhe. É o único bloco herói azul da tela.
- **Missão de hoje** visível sem rolar: versículo, referência, `+1` e ação
  sutil de concluir ("Li hoje" discreto, nunca botão sólido pesado).
- **Clubes**: 0 clubes = convite/estado vazio curto; 1 clube = card único de
  largura total; 2 ou mais = **carrossel de cards, 2 em 2** (deslize no
  mobile; setas, indicadores e teclado no desktop). Card compacto: nome da
  turma, livro ou próximo encontro, ocupação `1/20`. Tocar abre a turma.
- **Não existe bloco "Seu ritmo"** — foi removido por repetir cabeçalho,
  missão e meta. Não recrie.
- Estados vazios: sem livro em jornada (convite a adicionar pela Biblioteca),
  missão já feita (estado feito, sem botão), sem clube (convite).
- Aceite: nenhum número/título duplicado; registrar leitura no detalhe
  atualiza home, livro e meta; missão soma `+1` uma única vez.

## 3. Biblioteca e detalhe do livro

- Lista com **capa real** sempre; sem capa, capa tipográfica bem desenhada
  (título legível, autor/sobrenome, sem truncar no meio da palavra, sem
  inicial solta, sem bloco de cor). Status próprios: **Na fila, Em jornada,
  Concluído, Pausado**.
- Adicionar livro: busca por **ISBN** (digitar ou escanear) traz título,
  autor e capa; ou cadastro manual com **foto da capa** enviada pelo usuário.
  Sem configurar cor de capa.
- **Detalhe do livro** é onde a leitura se atualiza: capa, título, autor,
  progresso uma vez, campo "página onde parou" pré-preenchido, atalhos
  `+5 +10 +15 +20`, minutos opcionais, meta do dia uma única vez
  (`10/20` ou `20 min`), avaliação e datas.
- **Anotações por livro** acumulam em ordem; cada anotação pode guardar a
  página. Ao concluir o livro, o app gera o **compilado** das anotações
  (leitura corrida, compartilhável/exportável).
- Regra central: **progresso é sempre registrado pela página onde o usuário
  parou** (`logreadingatpage`). É esse registro que alimenta progresso do
  livro e meta em páginas; minutos alimentam a meta em minutos.
- Estados vazios: biblioteca vazia (adicionar primeiro livro), livro sem
  anotações (convite curto a anotar), sem capa (tipográfica).
- Aceite: ISBN cadastra com capa; foto de capa persiste após redeploy;
  anotações acumulam e o compilado aparece ao concluir; registrar duas vezes
  a mesma página não duplica ponto nem progresso.

## 4. Bíblia, Strong e plano anual

- A aba **abre direto no texto, onde o usuário parou** (livro, capítulo,
  versículo persistidos). Escolha de tradução discreta, sem tela de
  configuração na entrada.
- **Bíblia Livre completa** (31.102 versículos no protótipo), servida
  capítulo a capítulo (`getbiblechapter`); nunca baixar a Bíblia inteira no
  aparelho. Busca no texto (`searchbible`) com referência e trecho.
- **ARA, NVI, ARC e NAA só como opções "em licenciamento"**, sem nenhum texto
  dessas traduções até haver licença formal. Nada de texto pirateado, nem
  temporário.
- **Strong hebraico/grego** (14.197 entradas no protótipo): tocar numa
  palavra/versículo abre a entrada (`getstrongentry`), busca por termo ou
  código (`searchstrong`, ex.: H7225, G3056), sob demanda e leve.
- Destaques e notas bíblicas por trecho, persistidos por usuário.
- **Plano anual (365 dias) vive em Missões**, não nesta aba: dias com check,
  progresso e atraso visíveis (`getbibleplan`).
- Estados vazios: primeira abertura (começo de Gênesis ou leitura do dia do
  plano), busca sem resultado, palavra sem entrada Strong.
- Aceite: abre onde parou; capítulo carrega rápido; contagem da Bíblia Livre
  conferida na carga; nenhuma tradução protegida com texto; Strong responde
  por palavra e por código; destaque/nota persistem.

## 5. Clube e Aprender

- **Clube privado**: turmas só com cadastrados; entrada por **link/código de
  convite** (`joinclubwithinvite`); limite de participantes com ocupação em
  marcação (`1/20` já diz quantas vagas faltam — não explique em texto).
  Limite cheio barra a entrada com mensagem curta e clara.
- Turma: nome, livro, cadência/formato (ex.: segundas online; quinzenal
  híbrido), membros com avatar no escafandro (foto ou iniciais), encontros,
  posts e comentários. Organizador cria/edita turma, regenera convite e
  remove membro.
- **Aprender dentro do Clube**: cursos, eventos e inscrições vivem nesta aba.
  Não existe aba Aprender separada. Inscrição respeita limite quando houver.
- **Página pública de convite** (`/convite/[codigo]`): nome da turma/livro e
  chamada para entrar, com Open Graph bonito no WhatsApp, **sem expor
  membros nem dados privados**.
- Estados vazios: sem clube (entrar com convite ou criar turma), turma sem
  posts/encontros, Aprender sem cursos/eventos.
- Aceite: só entra por convite; ocupação e limite corretos; convite público
  sem vazamento; cursos/eventos/inscrições dentro do Clube.

## 6. Missões (Hoje / Última / Objetivos / Conquistas)

Ordem exata da página:

1. **Hoje** — missão atual (versículo), referência, estado pendente ou feita,
   `+1`, ação sutil de concluir, reflexão opcional do usuário.
2. **Última missão** — a anterior mais recente, com data/dia e estado
   inequívoco: "Feita · +1" ou "Não feita".
3. **Objetivos** — o que está em andamento: meta do dia (`10/20` ou
   `20 min`), semana (`3/7`), plano anual, nível rumo ao próximo. Uma
   marcação por objetivo, barra quando fizer sentido.
4. **Conquistas** — marcos desbloqueados (permanentes, dourado, com data;
   repetíveis mostram a mais recente e contagem `3×` quando houver) e
   próximas bloqueadas com progresso compacto (`2/3`).

- Regras: missão diária `+1`; semana perfeita 7/7 vale **10**; nível a cada
  **50** pontos; catálogo de conquistas/objetivos em
  `dados/fabio-export.json` (chaves, pontos e alvos). Conquistas repetíveis
  registram por ocorrência/período (ver LEIA-ME, ponto 5).
- Objetivo é o que está em andamento; conquista é o que já foi desbloqueado.
  Não misture os dois nem repita número entre seções.
- Estados vazios: primeira missão (hoje pendente, sem última), nenhuma
  conquista ainda (próximas com progresso `0/alvo`).
- Aceite: semana perfeita credita 10 uma vez por semana; última missão certa
  no dia seguinte; plano anual com checks por ano; nível sobe a cada 50.

## 7. Celebrações e card compartilhável

- Celebrar: missão do dia, semana perfeita, subida de nível, livro concluído
  e marcos de sequência — efeito visual com o **mestre mergulhador**
  (mascote), bolhas/luz dourada com moderação, respeitando
  `prefers-reduced-motion`.
- **Card compartilhável** (WhatsApp/Instagram, download ou cópia) gerado só
  com tokens de marca — nenhuma cor hardcoded em canvas, senão o whitelabel
  quebra. Legível em claro e dark.
- Cada marco celebra **uma vez por ocorrência**; fechar a celebração não
  repete ao reabrir o app.
- Aceite: celebração dispara no marco certo, uma vez; card sai com a marca
  do tenant atual.

## 8. Página pública e convite

- Landing do movimento em Astro puro (SEO + Open Graph): o que é o
  Mergulhando, chamada para o app/clube, imagem `og.png` 1200×630 (ver
  `marca/`). Sem prometer o que o app ainda não faz.
- Convite de clube como na seção 5. Links públicos nunca expõem dados de
  membros, e-mails ou conteúdo privado.

## Reforço do design kit v2 (não contradizer o HANDOFF)

- Fundo claro **quase branco frio "system"** (nada de papel quente); dark
  parte do **quase preto frio**. Claro e dark testados em toda tela.
- Azul `#1D4ED8` só em destaque, **um herói azul por tela**; dourado
  `#E8B84B` só para missão/conquista.
- **Figtree** na interface, **Newsreader** em títulos e versículos; escala
  tipográfica enxuta; título sempre acima do metadado.
- **Marcações compactas** em vez de explicação: `1/12`, `+1`, `10/20`,
  `20 min`, `1/20`, `50/217`, `3/7`. A interface mostra a aplicação, nunca
  explica a regra. Nada de "vale 1 ponto" ou "restam 19 vagas".
- **Nada duplicado na tela**; home é status rápido, não área de trabalho.
- 5 abas (Início, Bíblia, Biblioteca, Clube, Missões), Aprender dentro do
  Clube; densidade arejada; toque mínimo 44px; componentes únicos numa fonte
  só, inclusive na Bíblia.
- Mascote **mestre mergulhador** ≠ foto do usuário no escafandro. Cabeceira é
  só referência de estrutura: nunca copiar layout, nomes, status ou linguagem.
- Linguagem natural em pt-BR, cara de product designer, nada de visual
  genérico de "app de IA".
