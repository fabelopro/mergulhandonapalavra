"""Gera src/dados/dicionario.json a partir dos dicionários bíblicos abertos da UBS em português.
Fonte: https://github.com/ubsicap/ubs-open-license (CC BY-SA 4.0). O arquivo gerado segue a mesma licença.
Uso: python3 ferramentas/dicionario.py PASTA_DO_CLONE
Saída: {código: [[sentidos curtos], definição, vezes, versículos, em_revisão]}, do uso mais comum ao mais raro.
Versículo = (livro*200+capítulo)*200+versículo em base 36; só os que conferem com strong-versos.json."""
import collections, json, pathlib, re, sys, unicodedata
R = pathlib.Path(__file__).resolve().parent.parent
D = pathlib.Path(sys.argv[1]) / 'dictionaries'
S = json.load(open(R / 'src/dados/strong.json')); V = json.load(open(R / 'src/dados/strong-versos.json'))
B = re.findall(r'"id": "(\w{3})"', open(R / 'src/lib/bible-books.ts').read()); assert len(B) == 66
ONDE = {(b, c + 1, v + 1): set(t.split()) for b in V for c, cap in enumerate(V[b]) for v, t in enumerate(cap) if t}

def b36(n):
    s = ''
    while n: n, r = divmod(n, 36); s = '0123456789abcdefghijklmnopqrstuvwxyz'[r] + s
    return s
def refs(t):
    l = [f'{B[int(x[:3]) - 1]} {int(x[3:6])}:{int(x[6:9])}' for x in re.findall(r'\d{14}', t) if int(x[:3]) <= 66]
    return NOMES(l[0]) if l else ''
nomes = dict(re.findall(r'"id": "(\w{3})",\s*"name": "([^"]+)"', open(R / 'src/lib/bible-books.ts').read()))
NOMES = lambda r: f'{nomes[r[:3]]} {r[4:]}'
def limpar(t):
    t = re.sub(r'\|\w+\*?', '', t)  # itálico
    # no hebraico a numeração é outra: melhor sem a referência do que com uma errada
    t = re.sub(r'\{S:([^}]*)\}', lambda m: refs(m[1]) if m[1][:3] > '039' else '', t)
    t = re.sub(r'\{L:([^<}]*)<[^}]*\}', r'\1', t); t = re.sub(r'\{A:([^}]*)\}', r'\1', t); t = re.sub(r'\{D:([^<}]*)(<[^}]*)?\}', r'\1', t); t = re.sub(r'\{\w+:[^}]*\}', '', t)
    t = re.sub(r'\[[a-z]{1,2}\]', '', t)
    return re.sub(r'\s+', ' ', t)
def definicao(t):
    t = limpar(t)
    # "(derivação de ..., “...”)" é nota técnica: sai inteira, contando os parênteses
    m = re.match(r'\s*\((derivação|ampliação|extensão)[^()]*(\([^()]*\)[^()]*)*\)\s*', t)
    if m and len(t) - m.end() > 8: t = t[m.end():]
    t = re.sub(r'\b(daí|portanto|então|assim|logo):\s*=?\s*', r'\1, ', t); t = re.sub(r'[=►◄≈<>]', ' ', t)
    t = re.sub(r'\(\s*\)', '', t); t = re.sub(r'\s+([,;.:)])', r'\1', t); t = re.sub(r'\(\s+', '(', t); t = re.sub(r'\s+', ' ', t).strip(' ;,.')
    return t[:1].upper() + t[1:] + '.' if t else ''
def curto(g):
    g = re.sub(r'\s*>\s*', ', no sentido de ', limpar(g)); return re.sub(r'\s+', ' ', g).strip(' ;,.')
liso = lambda t: ''.join(c for c in unicodedata.normalize('NFD', t) if unicodedata.category(c)[0] == 'L').lower()

saida = collections.defaultdict(list)
for letra, arq in (('G', 'greek/JSON/UBSGreekNTDic-v1.1-pt.JSON'), ('H', 'hebrew/JSON/UBSHebrewDic-v0.9.4-pt.JSON')):
    dic = json.load(open(D / arq, encoding='utf-8-sig'))
    cods = [{letra + str(int(n)) for c in x['StrongCodes'] or [] for n in re.findall(r'\d+', c)[:1]} for x in dic]
    todos = set().union(*cods)
    porlema = collections.defaultdict(set)
    for k, e in S.items():
        if k[0] == letra and k not in todos: porlema[liso(e[0])].add(k)
    if letra == 'G': porlema[liso('Ἱεροσόλυμα')].add('G2419')  # Jerusalém nas duas grafias
    for x, c in zip(dic, cods): c |= porlema.get(liso(x['Lemma']), set()); c &= S.keys()
    # a numeração hebraica dos Salmos conta o título: descobre o desvio de cada capítulo
    soma = collections.defaultdict(collections.Counter)
    for x, c in zip(dic, cods):
        nums = {k[1:] for k in c}
        for bf in x['BaseForms']:
            for m in bf['LEXMeanings']:
                for r in m['LEXReferences'] or []:
                    if int(r[:3]) > 66: continue
                    b, cap, v = B[int(r[:3]) - 1], int(r[3:6]), int(r[6:9])
                    for dv in (0, -1, -2, 1):
                        if nums & ONDE.get((b, cap, v + dv), set()): soma[b, cap][dv] += 1
    desvio = {k: (max(n, key=n.get) if max(n.values()) > 1.25 * n[0] else 0) for k, n in soma.items()}
    print(letra, 'capítulos com desvio', sum(1 for v in desvio.values() if v))
    for x, c in zip(dic, cods):
        for bf in x['BaseForms']:
            for m in bf['LEXMeanings']:
                s = next((s for s in m['LEXSenses'] or [] if s['LanguageCode'] == 'pt'), None)
                if not s: continue
                gl = list(dict.fromkeys(filter(None, map(curto, s['Glosses'])))); df = definicao(s['DefinitionShort'])
                if not gl and not df: continue
                onde = [(B[int(r[:3]) - 1], int(r[3:6]), int(r[6:9])) for r in m['LEXReferences'] or [] if int(r[:3]) <= 66]
                onde = [(b, cap, v + desvio.get((b, cap), 0)) for b, cap, v in onde]
                for k in c:
                    meus = sorted({(B.index(b) + 1, cap, v) for b, cap, v in onde if k[1:] in ONDE.get((b, cap, v), ())})
                    saida[k].append([gl, df, len(onde), ' '.join(b36((b * 200 + cap) * 200 + v) for b, cap, v in meus), 1 if s.get('AIGenerated') else 0])
for k, l in saida.items():
    l.sort(key=lambda s: -s[2])
    if len(l) == 1: l[0][3] = ''  # um sentido só não precisa de lugar
ordem = {k: saida[k] for k in S if k in saida}
json.dump(ordem, open(R / 'src/dados/dicionario.json', 'w'), ensure_ascii=False, separators=(',', ':'))
tot = achou = 0
for (b, c, v), ks in ONDE.items():
    p = 'H' if B.index(b) < 39 else 'G'; cod = b36(((B.index(b) + 1) * 200 + c) * 200 + v)
    for k in ks:
        l = saida.get(p + k); tot += 1; achou += bool(l and (len(l) == 1 or any(f' {cod} ' in f' {s[3]} ' for s in l)))
print('palavras', len(ordem), 'de', len(S), '| com o sentido do versículo', round(achou / tot, 3), '| sobras de marcação', sum(bool(re.search(r'[{}►◄≈<>]', s[1] + ''.join(s[0]))) for l in ordem.values() for s in l))
