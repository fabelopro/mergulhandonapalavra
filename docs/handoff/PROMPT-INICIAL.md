# Prompt inicial — continuar o Mergulhando na Palavra

Dois prompts prontos para colar, um para cada ferramenta. Abra o projeto
neste repositório/pasta antes de colar. Os dois dizem a mesma coisa; use o
da ferramenta que você abrir.

## Para o Claude Code

```text
Você vai continuar o desenvolvimento do Mergulhando na Palavra, um app de
leitura cristão em Astro (SSR) + React islands + MySQL, para hospedar na
Hostinger Cloud Professional.

Antes de escrever qualquer código:
1. Leia README.md, HANDOFF.md e database/schema.sql inteiros.
2. Explore a estrutura atual do projeto e confirme o que já existe.
3. Me devolva um resumo curto confirmando seu entendimento: o que é o
   produto, o estado atual honesto do pacote (esqueleto, sem telas
   portadas, schema ainda não executado em MySQL real), as decisões de
   design inegociáveis e a ordem de portagem.

Depois do resumo, proponha o plano da primeira etapa apenas — conta e
perfil (e-mail/senha com hash e sessão revogável, foto dentro do
escafandro ampliado com arrastar/zoom, reivindicar dados existentes sem
perder nada) — com arquivos que pretende criar/alterar, rotas de API,
tabelas envolvidas e como vai testar. Espere minha aprovação do plano
antes de codar.

Regras durante todo o trabalho:
- Uma etapa por vez, na ordem do HANDOFF. Não avance com etapa quebrada.
- Rode build e testes a cada etapa e me mostre o resultado real, não uma
  promessa. Se algo falhar, diga o que falhou.
- Respeite as decisões de design do HANDOFF sem reabri-las: fundo claro
  frio quase branco, dark quase preto frio, azul #1D4ED8 com um herói por
  tela, dourado #E8B84B só em conquista/missão, marcações compactas
  ("+1", "10/20", "1/20"), copy que mostra a aplicação e nunca explica a
  regra, nada duplicado na tela, home como status rápido, 5 abas,
  mascote "mestre mergulhador" distinto da foto do usuário no escafandro.
- Nada de texto de ARA, NVI, ARC ou NAA sem licença; nada copiado do app
  Cabeceira; nenhuma credencial em código, commit ou chat.
- Não faça deploy nem mexa em banco/DNS sem eu estar no painel.
- Placeholder só se for honesto e nomeado. Não finja tela pronta.
```

## Para o Codex (ChatGPT)

```text
Você vai continuar o desenvolvimento do Mergulhando na Palavra, um app de
leitura cristão em Astro (SSR) + React islands + MySQL, para hospedar na
Hostinger Cloud Professional.

Antes de escrever qualquer código:
1. Leia README.md, HANDOFF.md e database/schema.sql inteiros.
2. Explore a estrutura atual do projeto e confirme o que já existe.
3. Me devolva um resumo curto confirmando seu entendimento: o que é o
   produto, o estado atual honesto do pacote (esqueleto, sem telas
   portadas, schema ainda não executado em MySQL real), as decisões de
   design inegociáveis e a ordem de portagem.

Depois do resumo, proponha o plano da primeira etapa apenas — conta e
perfil (e-mail/senha com hash e sessão revogável, foto dentro do
escafandro ampliado com arrastar/zoom, reivindicar dados existentes sem
perder nada) — com arquivos que pretende criar/alterar, rotas de API,
tabelas envolvidas e como vai testar. Espere minha aprovação do plano
antes de codar.

Regras durante todo o trabalho:
- Uma etapa por vez, na ordem do HANDOFF. Não avance com etapa quebrada.
- Rode build e testes a cada etapa e me mostre o resultado real, não uma
  promessa. Se algo falhar, diga o que falhou.
- Respeite as decisões de design do HANDOFF sem reabri-las: fundo claro
  frio quase branco, dark quase preto frio, azul #1D4ED8 com um herói por
  tela, dourado #E8B84B só em conquista/missão, marcações compactas
  ("+1", "10/20", "1/20"), copy que mostra a aplicação e nunca explica a
  regra, nada duplicado na tela, home como status rápido, 5 abas,
  mascote "mestre mergulhador" distinto da foto do usuário no escafandro.
- Nada de texto de ARA, NVI, ARC ou NAA sem licença; nada copiado do app
  Cabeceira; nenhuma credencial em código, commit ou chat.
- Não faça deploy nem mexa em banco/DNS sem eu estar no painel.
- Placeholder só se for honesto e nomeado. Não finja tela pronta.
```

## Depois da primeira etapa

Repita o mesmo rito a cada etapa da ordem do HANDOFF (Início, Biblioteca,
Bíblia, Clube/Aprender, Missões, Celebrações, Público): plano curto,
aprovação, código, build/testes com resultado real, conferência visual em
claro e dark, mobile e desktop.
