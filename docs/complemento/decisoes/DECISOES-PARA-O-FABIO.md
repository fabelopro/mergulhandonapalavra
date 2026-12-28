# Decisões do Fabio — tomadas e pendentes

## Já decidida

### Whitelabel multi-tenant — decidida em 2026-12-28

**Um sistema só, com várias igrejas dentro.** Não é uma instalação por
igreja.

- `tenant_id` desde o início em tudo que é dado de usuário/comunidade.
- Marca e subdomínio por igreja (`igreja.dominio`), resolvidos no servidor;
  nome, cores, logo e mascote vêm da configuração do tenant.
- Dados isolados por igreja: pessoas, clubes, encontros, posts, cursos,
  eventos, inscrições e uploads. Toda consulta filtra por tenant no servidor.
- **Bíblia Livre e Strong compartilhados** entre todas as igrejas, numa
  carga só, sem duplicar versículo por tenant.
- O Mergulhando na Palavra é o **tenant 1**, não um caso especial no código.
- Instalação separada por igreja só volta à mesa como opção enterprise
  futura, se algum cliente exigir isolamento físico e pagar por isso.

## Pendentes (só o Fabio decide)

### 1. Domínio do Mergulhando

Qual domínio vai ser a casa do app? Ele define `SITE_URL`, links de convite,
`og:image`, e-mails de recuperação e o subdomínio padrão das igrejas.

- Recomendação: domínio curto, fácil de falar e digitar no WhatsApp, com o
  nome do movimento; registrar também a variação óbvia para evitar confusão.
- Enquanto não decide: desenvolvimento segue em subdomínio temporário, mas
  **não** envie convites reais nem cadastre e-mail transacional definitivo.

### 2. Provedor de e-mail transacional

Confirmação de cadastro e recuperação de senha dependem de envio real desde
a etapa 1 (conta/perfil).

- Opções típicas: SMTP do próprio domínio na Hostinger (simples, já incluso,
  mas reputação de envio é sua) ou serviço transacional dedicado (melhor
  entregabilidade, custo por volume, mais uma conta para gerir).
- Recomendação: começar pelo SMTP do domínio **se** SPF/DKIM/DMARC forem
  configurados e testados (caixa de entrada, não spam); migrar para serviço
  dedicado quando o volume de igrejas crescer. A função de envio nasce
  trocável por variável de ambiente, então a troca não exige reescrever fluxo.
- Decisão necessária antes do primeiro usuário real fora o Fabio.

### 3. E-mail, senha e foto atuais do protótipo

Por segurança, nada disso foi exportado: sem e-mail, sem senha/hash, sem
foto no pacote.

- Recomendação (já assumida na exportação): o Fabio **redefine e-mail e
  senha no novo app** e **reenvia a foto** para o escafandro; a conta nova
  reivindica os dados importados (livro, notas, clubes, missões, pontos).
- Códigos de convite dos clubes também são **regenerados** no novo app;
  links antigos do protótipo não devem continuar valendo.
- Se o Fabio preferir outro caminho (ex.: manter o mesmo e-mail como
  identificador da importação), dizer antes da importação — depois dela,
  trocar identificador vira migração.
