# Bíblia e Strong — fontes, licenças e carga

Os textos **não** vão neste pacote (são grandes e têm licença própria).
Aqui estão as fontes verificáveis para obtê-los, o formato esperado e como
carregar no MySQL de forma idempotente. No protótipo são **31.102
versículos** da Bíblia Livre e **14.197 entradas** Strong — use esses
números como conferência de ordem de grandeza, não como verdade absoluta:
a contagem final depende da edição/fonte escolhida e deve ser registrada na
carga.

Bíblia e Strong são **compartilhados entre todas as igrejas** do sistema
multi-tenant (decisão do Fabio em 2026-12-28): uma carga só, sem
`tenant_id` nessas tabelas, sem duplicar versículo por igreja.

## Bíblia Livre (BLIVRE) — fonte confirmada

- **Licença**: Creative Commons Atribuição 3.0 Brasil (CC BY 3.0 BR).
  Autores: Diego Santos, Mario Sérgio e Marco Teles (edição de fevereiro de
  2018). Reprodução permitida com atribuição de fonte e autores — mantenha o
  aviso de copyright na tabela `bible_versions` e numa tela de créditos.
- **Fonte estruturada confirmada na busca**:
  - Open Bibles — repositório de traduções livres em XML padronizado, com o
    arquivo `por-blivre.usfx.xml` (USFX), listado como CC BY 3.0 BR:
    https://github.com/seven1m/open-bibles/
  - Créditos e licença também descritos em:
    https://palavra-web.vercel.app/creditos
- **Formato esperado**: USFX (XML) com livros/capítulos/versículos marcados.
  Alternativas em JSON/SQLite existem em coletâneas da comunidade, mas
  confira a licença de cada arquivo antes de usar — a licença MIT de um
  repositório **não** cobre automaticamente o texto bíblico dentro dele.
- **Validação antes da carga**: 66 livros; contagem de versículos por livro
  comparada com uma referência conhecida; amostragem manual de versículos
  (início, meio e fim de cada testamento); nenhum versículo vazio; encoding
  UTF-8 com acentuação íntegra. Registre fonte, edição e data da obtenção.

## Léxico Strong hebraico/grego — fonte confirmada

- **Fonte recomendada**: STEPBible-Data (Tyndale House, Cambridge), léxicos
  breves TBESH (hebraico, a partir do BDB) e TBESG (grego, a partir de
  Abbott-Smith), com numeração Strong estendida.
  - Repositório canônico: https://github.com/STEPBible/STEPBible-Data
  - Proveniência e licença documentadas em:
    https://github.com/kbennett2000/concord/blob/HEAD/data/SOURCES.md
- **Licença**: Creative Commons Atribuição 4.0 (CC BY 4.0) para os dados do
  STEPBible; a numeração Strong original (1890) é domínio público. Mantenha a
  atribuição ao STEPBible.org/Tyndale House nos créditos do app.
- **Formato esperado**: arquivos de texto tabulado dos léxicos TBESH/TBESG
  (uma entrada por linha, com código Strong, lema, transliteração e
  definição breve). Conversores da comunidade geram JSON a partir deles;
  prefira converter da fonte canônica a depender de cópia de terceiros.
- **Contagem**: o protótipo tem 14.197 entradas (Strong clássico H+G). Os
  léxicos estendidos do STEPBible têm mais entradas (códigos com sufixo de
  desambiguação). Decida na carga: importar só os códigos clássicos
  (`H1`–`H8674`, `G1`–`G5624`) para bater com o protótipo, ou importar o
  estendido inteiro e ajustar a busca. Registre a escolha.
- **Ocorrências palavra a palavra** (`bible_word_occurrences`) são carga
  separada e opcional na primeira versão: exigem texto original marcado
  (TAGNT/TAHOT do STEPBible, também CC BY 4.0). Sem elas, o Strong funciona
  por busca de termo/código e por referência de versículo quando houver
  marcação; não prometa "toque em qualquer palavra" antes dessa carga.

## Traduções em licenciamento — aviso

**ARA, NVI, ARC e NAA não têm texto neste pacote nem devem ser importadas**
sem licença formal dos detentores. No app, aparecem apenas como opções "em
licenciamento" (`license_status = 'licensing'` no schema). Não baixe texto
dessas traduções de sites de terceiros, nem "temporariamente", nem para
teste interno que possa vazar para produção.

## Carga idempotente em lotes (destino: schema.sql)

Tabelas de destino já existentes em `database/schema.sql`:
`bible_versions`, `bible_books`, `bible_verses` (único por
versão/livro/capítulo/versículo, com FULLTEXT), `strong_lexicon` (único por
`strong_id`), `bible_word_occurrences` e `reading_plan_days`.

Pseudocódigo do importador (script fora do app, rodado uma vez por edição):

```
para cada livro do USFX (ordem 1..66):
  upsert bible_books (version_id da LIVRE, book_order, code, name,
                      testament, chapters)
  para cada capítulo, em lotes de ~500 versículos:
    INSERT INTO bible_verses (version_id, book_id, chapter, verse, text)
    VALUES (...)
    ON DUPLICATE KEY UPDATE text = VALUES(text);
  conferir contagem do livro contra o esperado; abortar se divergir

para cada entrada TBESH/TBESG (lotes de ~500):
  INSERT INTO strong_lexicon (strong_id, language, lemma,
                              transliteration, pronunciation,
                              definition, derivation)
  VALUES (...)
  ON DUPLICATE KEY UPDATE lemma = VALUES(lemma), ...;
```

Regras da carga:

- **Idempotente**: rodar de novo atualiza, não duplica. Nada de `TRUNCATE`
  em produção sem backup e janela combinada.
- **Em lotes com transação por lote**, para não travar o banco da Hostinger
  nem estourar tempo de execução; script retomável do último livro/lote.
- **Conferência ao final**: total de versículos, total por testamento,
  total de entradas Strong por idioma, busca FULLTEXT respondendo, capítulo
  de amostra abrindo na API. Anote os números no README do projeto.
- **Atribuição gravada**: `copyright_notice` da Bíblia Livre e crédito do
  STEPBible preenchidos na carga, não "depois".
- Plano anual (`reading_plan_days`, 365 dias): gerar a partir de uma tabela
  de referências revisada, com `references_json` por dia; conferir que os
  365 dias cobrem o plano sem buraco nem repetição indevida.
