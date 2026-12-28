# Marca e assets — mascote, escafandro, fontes, tokens e og.png

Os arquivos finais do mascote e do escafandro **não** vão neste pacote: eles
vivem no protótipo e precisam ser produzidos/ajustados no projeto novo a
partir desta especificação, com aprovação visual do Fabio. A `og.png`
1200×630 vai incluída (gerada por código, só formas e tipografia, sem foto
pessoal) como ponto de partida substituível.

No sistema multi-tenant (decisão do Fabio em 2026-12-28), marca é **por
igreja**: nome, cores, logo e mascote vêm da configuração do tenant, nunca
hardcoded. O Mergulhando é a marca do tenant 1; esta especificação descreve
a marca dele e o molde que as outras igrejas preenchem.

## Mascote — o mestre mergulhador

- Personagem-guia da marca: celebrações, conquistas, estados vazios, cards
  compartilháveis e boas-vindas. **Não** é o avatar do usuário e não é
  substituído pela foto de ninguém.
- **Quente, humano e latinizado**: pele morena, cabelo escuro, expressão
  acolhedora e sorridente. Estilo gamer amigável, adequado a ministério de
  igreja.
- **Nada de robô IA sombrio**: sem olhos brilhantes, sem metal escuro
  ameaçador, sem estética de ficção científica fria. Também nada de
  "branquinho demais" — correção explícita do Fabio.
- Roupa de mergulho clássica azul com detalhes dourados/metálicos, livro na
  mão ou por perto (a Palavra é o centro), bolhas/luz com moderação.
- Entregáveis sugeridos: versão principal (meio corpo), versão pequena para
  estados vazios, poses de celebração; PNG com fundo transparente em alta
  resolução + SVG quando o traço permitir. Legível de 44px a tela cheia.

Prompt de geração (ajustar ao gerador usado, aprovar com o Fabio):

> Mascote acolhedor de ministério cristão de leitura: mergulhador latino de
> pele morena e cabelo escuro, sorrindo, roupa de mergulho clássica azul
> #1D4ED8 com detalhes dourados #E8B84B, capacete antigo de mergulho
> (escafandro) aberto ou ao lado, segurando um livro, bolhas suaves ao
> redor, estilo ilustração gamer amigável, traço limpo, fundo transparente.
> Nada de robô, nada sombrio, sem olhos brilhantes.

## Escafandro — máscara da foto do usuário

- Avatar do usuário é o **capacete de mergulho antigo ampliado** funcionando
  como moldura/máscara fixa: azul com detalhes dourados/metálicos, vidro
  frontal grande e redondo.
- **Só a foto dentro do vidro muda** de usuário para usuário. A moldura é
  sempre a mesma (por tenant, a moldura pode ganhar a cor da marca).
- Foto com arrastar e zoom para enquadrar o rosto no vidro; reflexo de vidro
  sutil, sem esconder o rosto; legível mesmo a 44px; selo de nível onde já
  existe no cabeçalho.
- Sem foto: **iniciais do nome dentro do vidro**, sobre fundo claro do
  design kit — nunca bloco de cor vazia nem silhueta genérica.
- Participantes de clube usam o mesmo escafandro.
- Implementação: moldura como SVG/PNG com recorte circular do vidro
  (máscara CSS/SVG), foto recortada por `object-position`/escala salvos no
  perfil (`updatephotoframing`). A foto original fica em upload persistente,
  servida por rota com permissão.

## Fontes — Figtree e Newsreader

- **Figtree** (interface) e **Newsreader** (títulos e versículos), ambas do
  Google Fonts, licença **SIL Open Font License 1.1 (OFL)** — uso comercial,
  embutimento e self-host permitidos; não vender o arquivo da fonte sozinho.
  Origem: Figtree, de Erik Kennedy; Newsreader, da Production Type.
- **Self-host obrigatório**: baixar os WOFF2 (subsets latin/latin-ext,
  pesos usados apenas), servir do próprio domínio com `font-display: swap`
  e preload da fonte de interface. Nada de CDN de fontes em produção
  (privacidade, velocidade e independência de terceiros).
- Escala tipográfica enxuta do design kit v2: poucos papéis, título sempre
  acima do metadado, números tabulares nas marcações (`10/20`, `1/20`).

## Tokens de cor (design kit v2)

| Token | Valor | Uso |
|---|---|---|
| Azul do mergulhador | `#1D4ED8` | Ação e destaque; um herói por tela |
| Água clara | `#7FB0FF` | Apoio sobre azul |
| Abismo | `#071A3A` | Texto e profundidade |
| Fundo claro | quase branco frio "system" | Fundo do app no claro (nada de papel quente) |
| Fundo dark | quase preto frio | Fundo do app no dark, contrastes a partir dele |
| Superfície | branco / equivalente dark | Cards e campos |
| Luz (dourado) | `#E8B84B` | Só missão e conquista |
| Sucesso / erro | tokens semânticos próprios | Concluído/confirmado; erro/destrutivo |

Regra: **nenhuma cor fora dos tokens** — inclusive em canvas de card
compartilhável e na og.png. É isso que faz a marca por igreja funcionar:
trocar os tokens do tenant troca a cara sem tocar nos fluxos.

## Imagem de compartilhamento — og.png 1200×630

- Incluída em `marca/og.png`, gerada por código (formas + tipografia, sem
  foto pessoal): fundo abismo/azul do mergulhador, bolhas suaves, título
  "Mergulhando na Palavra" e chamada curta de leitura/clube.
- **Área segura**: manter título e chamada dentro da margem central
  (evitar ~60px das bordas), porque WhatsApp/Instagram cortam as laterais
  em algumas pré-visualizações. Texto grande o bastante para ler em
  miniatura de celular.
- Uso: `og:image` da landing e da página de convite (convite pode ganhar
  variação com nome da turma depois). Arquivo final em `public/og.png` do
  projeto Astro, com URL absoluta a partir do domínio escolhido.
- Por tenant: gerar a og.png a partir dos tokens/nome da igreja; não reusar
  a imagem do Mergulhando para outra marca.

Prompt para uma versão ilustrada futura (com o mascote aprovado):

> Imagem horizontal 1200×630, fundo azul profundo #071A3A a #1D4ED8,
> mascote mergulhador latino acolhedor segurando um livro à direita,
> bolhas douradas suaves, título "Mergulhando na Palavra" em serifada clara
> à esquerda dentro da área segura central, chamada curta sobre leitura e
> clube, sem texto pequeno, sem foto de pessoas reais.
