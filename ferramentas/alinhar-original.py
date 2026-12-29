"""Liga cada palavra da Bíblia Livre ao código Strong, por alinhamento estatístico nos dois sentidos.
Só grava ligações com boa evidência; palavra incerta fica sem link.
Uso: pip install eflomal snowballstemmer && python3 ferramentas/alinhar-original.py [bpm nbv arc]
Sem argumento, trata a Bíblia Livre. Saída: public/biblia/[VERSAO/]original/LIVRO.json, [capítulo][versículo] = "índice:código ..." (índice da palavra no texto)."""
import json,os,re,tempfile,subprocess,sys,collections,math,unicodedata
import snowballstemmer
R=str(__import__('pathlib').Path(__file__).resolve().parent.parent)+'/';st=snowballstemmer.stemmer('portuguese')
L=json.load(open(R+'src/dados/strong.json'));V=json.load(open(R+'src/dados/strong-versos.json'))
src=open(R+'src/lib/bible-books.ts').read();B=re.findall(r'"id": "(\w{3})"',src);assert len(B)==66
W=re.compile(r'[^\W\d_]+')
# formas irregulares que o radicalizador separa
IRR={}
for base,fs in {'ser':'é era eram foi foram será serão seja sejam sou são somos sois fui fosse fossem sendo sido serei eras és','dizer':'disse disseram diz dizem dizendo dito dirá dirás digo diga dizei dize disser dissera direi diziam dizia dizes','fazer':'fez fizeram faz fazem fazendo feito fará farão faça façam farei fizer fizesse fizeste faze fazei faço fazia faziam feita feitos fizestes fiz farás','ir':'vai vão vou irá irão irei ide vá foste ia iam indo ido','vir':'veio vieram vem vêm virá virão venha venham vindo vinha vinham vinde vier viesse','dar':'deu deram dá dão dará darão darei dê deem dando dado dada dai der desse dei darás deste','ver':'viu viram vê vejo verá verão veja vejam vendo visto vede vi verás vês','ter':'tem têm tinha tinham teve tiveram terá terão tenha tenham tendo tido tenho tens tiver','trazer':'trouxe trouxeram traz trará trarão traga trazendo trouxer trazei','pôr':'pôs puseram põe porá porão ponha pondo posto posta porei puser pus','saber':'sabe sabem soube souberam saberá saberão sei saiba saibam sabia sabendo sabeis sabeis','ouvir':'ouve ouviu ouviram ouvi ouça ouçam ouço','querer':'quer querem quis quiseram queira quero quiser','poder':'pode podem pôde puderam poderá poderão possa possam posso podia podiam','estar':'está estão estava estavam esteve estiveram estará estarão esteja estejam estou estando','haver':'há houve havia haverá haverão haja','morrer':'morto mortos morta','rei':'reis','lei':'leis','homem':'homens','todo':'tudo todos toda todas','não':'nem'}.items():
    for f in [base]+fs.split(): IRR[f]='_'+base
rad=lambda w:IRR.get(w) or unicodedata.normalize('NFD',st.stemWord(w)).encode('ascii','ignore').decode() or w
PARA=set('o a os as um uma uns umas de do da dos das em no na nos nas por pelo pela pelos pelas para ao aos à às com sem sob sobre e ou mas que se lhe lhes me te vos nos lo la los las mo ma lho lha seu sua seus suas meu minha meus minhas teu tua teus tuas nosso nossa nossos nossas vosso vossa vossos vossas ele ela eles elas dele dela deles delas nele nela neles nelas este esta estes estas esse essa esses essas aquele aquela aqueles aquelas isto isso aquilo deste desta destes destas desse dessa desses dessas daquele daquela daqueles daquelas neste nesta nesse nessa naquele naquela como quando porque pois porém também já mais ainda até desde entre eis então assim quem qual quais cujo cuja cujos cujas onde eu tu nós vós ti mim si é são foi era eram foram ser será serão seja sejam há sido sendo estava está estavam estão tem têm tinha havia num numa ali lá aqui portanto logo ora contra após diante perante nisto nisso disto disso daí àquele àquela àqueles contudo mesmo mesma mesmos mesmas outra outro outros outras tão tanto quanto muito você vocês'.split())
FUNC_H={'853','3588','834','5921','413','1961','3605','4480','5973','854','3651','1571','2009','518','176','227','5704','3644','1931','1992','2088','2063','428','589','595','859','2005','4994','2007'}
FUNC_G={'3588','2532','1161','1722','1519','1537','1909','846','1473','4771','3739','3754','1063','2443','4314','575','1223','2596','3326','5259','4012','5228','3767','1487','1437','5613','3778','1565','302','5037','1510','235','2228','3844','1438','5100','2193','2089','2235','4183'}
def go(p,books):
    S=[];T=[];K=[]
    for b in books:
        tx=json.load(open(R+f'public/biblia/{VERSAO}{b}.json'))
        for c,cap in enumerate(tx):
            for v,t in enumerate(cap):
                try: cs=V[b][c][v]
                except (IndexError,KeyError): cs=''
                w=[x.lower() for x in W.findall(t)]
                if cs and w: S.append(cs.split());T.append(w);K.append((b,c,v))
    # as traduções do dicionário entram como pares extras: ancoram palavras raras
    with open(p+'.s','w') as f,open(p+'.t','w') as g:
        for s,t in zip(S,T): f.write(' '.join(s)+'\n');g.write(' '.join(rad(x) for x in t)+'\n')
    subprocess.run(['eflomal-align','-s',p+'.s','-t',p+'.t','-f',p+'.f','-r',p+'.r','-m','3','--overwrite'],check=True,stderr=subprocess.DEVNULL)
    rd=lambda q:[{tuple(map(int,x.split('-'))) for x in l.split()} for l in open(q)]
    return S,T,K,rd(p+'.f'),rd(p+'.r')
def links(p,books):
    S,T,K,F,Rv=go(p,books);func=FUNC_H if p=='H' else FUNC_G
    both=collections.Counter();cs=collections.Counter();ct=collections.Counter()
    for s,t,f,r in zip(S,T,F,Rv):
        for i,j in f&r: both[s[i],rad(t[j])]+=1
        cs.update(set(s));ct.update({rad(x) for x in t})
    dom=collections.defaultdict(collections.Counter)
    for (a,b),n in both.items(): dom[a][b]+=n
    out={};tot=cont=0
    for s,t,f,r,k in zip(S,T,F,Rv,K):
        cand={}
        for i,j in f|r:
            a,b=s[i],rad(t[j])
            if t[j] in PARA or a in func and t[j] not in('todo','todos','toda','todas','tudo'): continue
            if p+a not in L: continue
            n=both[a,b];ps=n/max(1,sum(dom[a].values()));pt=n/ct[b];inter=(i,j) in f and (i,j) in r
            sc=ps+pt
            good=(inter and (n>=2 and sc>=.05 or n==1 and cs[a]<=2 and ct[b]<=2)) or (n>=4 and sc>=.30)
            if good:
                q=(inter,sc)
                if j not in cand or q>cand[j][0]: cand[j]=(q,i)
        # cada ocorrência no original cobre só palavras vizinhas
        byi=collections.defaultdict(list)
        for j,(q,i) in cand.items(): byi[i].append((q,j))
        keep={}
        for i,l in byi.items():
            l.sort(reverse=True);b0=l[0][1];keep[b0]=s[i]
            for q,j in l[1:]:
                if abs(j-b0)<=2 and q[0]: keep[j]=s[i]
        out[k]=keep;tot+=len(keep);cont+=sum(x not in PARA for x in t)
    print(p,'links',tot,'de',cont,'palavras de conteudo',round(tot/cont,3))
    return out
for nome in sys.argv[1:] or ['']:
    VERSAO=nome and nome+'/';O={};os.chdir(tempfile.mkdtemp());print(nome or 'livre');O.update(links('H',B[:39]));O.update(links('G',B[39:]))
    D=R+f'public/biblia/{VERSAO}original/';os.makedirs(D,exist_ok=True);tam=0
    for b in B:
        tx=json.load(open(R+f'public/biblia/{VERSAO}{b}.json'))
        o=[[' '.join(f'{i}:{s}' for i,s in sorted(O.get((b,c,v),{}).items())) for v in range(len(cap))] for c,cap in enumerate(tx)]
        s=json.dumps(o,separators=(',',':'));open(D+b+'.json','w').write(s);tam+=len(s)
    print('KB',tam//1024)
