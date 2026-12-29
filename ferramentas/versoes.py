"""Converte as traduções abertas para public/biblia/VERSAO/LIVRO.json, na contagem de versículos da Bíblia Livre.
Fontes (baixe para PASTA): por-bpm.usfx.xml e por-onbv.usfx.xml de https://github.com/seven1m/open-bibles (salve como
por-bpm.xml e por-onbv.xml) e o clone https://github.com/RomuloCSR/biblia-almeida-arc-1911-site em PASTA/arc.
Uso: python3 ferramentas/versoes.py PASTA && python3 ferramentas/alinhar-original.py bpm nbv arc"""
import glob, html, json, os, pathlib, re, sys
R = pathlib.Path(__file__).resolve().parent.parent; P = pathlib.Path(sys.argv[1])
B = re.findall(r'"id": "(\w{3})"', open(R / 'src/lib/bible-books.ts').read()); assert len(B) == 66
L = {b: json.load(open(R / f'public/biblia/{b}.json')) for b in B}

def usfx(arq):
    x = open(P / arq, encoding='utf-8').read(); out = {}
    for m in re.finditer(r'<book id="(\w+)"[^>]*>(.*?)</book>', x, re.S):
        if m[1] not in B: continue
        t = re.sub(r'<(f|x|fe|ef|rem|toc|h|id|s|r|mt|ms|mr|sr|qa|cl|cp|ide)\b[^>]*/>', '', m[2])
        for tag in 'f x fe ef rem toc h id s r mt ms mr sr qa cl cp ide xt'.split(): t = re.sub(rf'<{tag}\b[^>]*>.*?</{tag}>', '', t, flags=re.S)
        caps = {}; c = v = None
        for p in re.split(r'(<c id="\d+"[^>]*/?>|<v id="[^"]+"[^>]*/?>|<ve\s*/>)', t):
            a = re.match(r'<c id="(\d+)"', p); w = re.match(r'<v id="(\d+)', p)
            if a: c = int(a[1]); v = None
            elif w: v = int(w[1]); caps.setdefault(c, {}).setdefault(v, '')
            elif p.startswith('<ve'): v = None
            elif v and c: caps[c][v] += re.sub(r'<[^>]+>', ' ', p)
        out[m[1]] = caps
    return out
def arc():
    o = {}
    for f in glob.glob(str(P / 'arc/texto/json/*.json')):
        for x in json.load(open(f)): o.setdefault(os.path.basename(f)[3:6], {}).setdefault(x['cap'], {})[x['vers']] = x['texto']
    return o
def limpar(t):
    t = re.sub(r'```\w*', '', html.unescape(t)); t = re.sub(r'\s+', ' ', t)
    return re.sub(r'([(“‘])\s+', r'\1', re.sub(r'\s+([,.;:!?)”’])', r'\1', t)).strip()

for nome, o in (('bpm', usfx('por-bpm.xml')), ('nbv', usfx('por-onbv.xml')), ('arc', arc())):
    # a doxologia de Romanos vem no fim do capítulo 14 em algumas edições
    if 24 in o['ROM'][14]:
        for i in range(3): o['ROM'][16][25 + i] = o['ROM'][14].pop(24 + i)
    D = R / f'public/biblia/{nome}'; D.mkdir(exist_ok=True); vazios = []; sobra = []
    for b in B:
        caps = []
        for i, c in enumerate(L[b]):
            q = o[b][i + 1]; vs = [limpar(q.get(v, '')) for v in range(1, len(c) + 1)]
            extra = [limpar(q[v]) for v in sorted(q) if v > len(c)]
            if any(extra): sobra.append(f'{b} {i + 1}'); vs[-1] = ' '.join([vs[-1], *extra])  # último versículo dividido em dois
            vazios += [f'{b} {i + 1}:{v + 1}' for v, t in enumerate(vs) if not t]; caps.append(vs)
        assert len(o[b]) == len(L[b]), b
        json.dump(caps, open(D / f'{b}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(nome, 'sem texto:', vazios, '| unidos ao último:', sobra)
