# Dados do dicionário Strong

- `strong-versos.json`: códigos Strong de cada versículo, dos textos marcados TAHOT e TAGNT (STEPBible.org, Tyndale House Cambridge, CC BY 4.0).
- `strong.json`: `[lema, transliteração, sentido curto em inglês, ocorrências, traduções em português]`. As traduções foram calculadas por alinhamento estatístico entre o texto original e a Bíblia Livre (CC BY 3.0 BR); não são de nenhum léxico publicado.
- `public/biblia/original/*.json`: ligação de cada palavra da Bíblia Livre com o código Strong do versículo, gerada por `ferramentas/alinhar-original.py`. É um cálculo estatístico; palavra incerta fica sem ligação.
