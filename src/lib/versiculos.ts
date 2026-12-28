// Versículos da garrafa (missão "Espalhe a Palavra"), texto da Bíblia Livre (CC BY 3.0 BR). A lista gira por dia.
// Só entram versículos que exaltam a Palavra de Deus e a sua sabedoria.
export interface VersoDoDia { livro: string; capitulo: number; versiculo: number; reference: string; text: string; /** trecho grifado, igual ao que está em text */ destaque?: string }

const INICIO = '2026-12-29';
const VERSOS: VersoDoDia[] = [
  {"livro": "ISA", "capitulo": 40, "versiculo": 8, "reference": "Isaías 40:8", "text": "A erva se seca, as flores caem; porém a palavra do nosso Deus continua firme para sempre.", "destaque": "a palavra do nosso Deus continua firme para sempre"},
  {"livro": "PRO", "capitulo": 2, "versiculo": 6, "reference": "Provérbios 2:6", "text": "Porque o SENHOR dá sabedoria; de sua boca vem o conhecimento e o entendimento.", "destaque": "o SENHOR dá sabedoria"},
  {"livro": "PSA", "capitulo": 119, "versiculo": 105, "reference": "Salmos 119:105", "text": "Tua palavra é lâmpada para meus pés e luz para meu caminho.", "destaque": "lâmpada para meus pés e luz para meu caminho"},
  {"livro": "ROM", "capitulo": 11, "versiculo": 33, "reference": "Romanos 11:33", "text": "Ó profundidade das riquezas, tanto da sabedoria como do conhecimento de Deus! Quão incompreensíveis são os seus juízos, e inimagináveis os seus caminhos!", "destaque": "Ó profundidade das riquezas"},
  {"livro": "HEB", "capitulo": 4, "versiculo": 12, "reference": "Hebreus 4:12", "text": "Porque a palavra de Deus é viva e eficaz, e mais afiada do que toda espada de dois gumes, e que penetra até a divisão da alma e do espírito, das juntas e das medulas, e é apta para julgar os pensamentos e intenções do coração.", "destaque": "a palavra de Deus é viva e eficaz"},
  {"livro": "COL", "capitulo": 2, "versiculo": 3, "reference": "Colossenses 2:3", "text": "Nele estão ocultos todos os tesouros da sabedoria e do conhecimento.", "destaque": "todos os tesouros da sabedoria e do conhecimento"},
  {"livro": "MAT", "capitulo": 4, "versiculo": 4, "reference": "Mateus 4:4", "text": "Mas Jesus respondeu: Está escrito: Não só de pão viverá o ser humano, mas de toda palavra que sai da boca de Deus.", "destaque": "toda palavra que sai da boca de Deus"},
  {"livro": "JOB", "capitulo": 12, "versiculo": 13, "reference": "Jó 12:13", "text": "Com Deus está a sabedoria e a força; o conselho e o entendimento lhe pertencem.", "destaque": "Com Deus está a sabedoria e a força"},
  {"livro": "PSA", "capitulo": 119, "versiculo": 103, "reference": "Salmos 119:103", "text": "Como são doces tuas palavras ao meu paladar! Mais que o mel em minha boca.", "destaque": "Mais que o mel em minha boca"},
  {"livro": "PRO", "capitulo": 3, "versiculo": 19, "reference": "Provérbios 3:19", "text": "O SENHOR com sabedoria fundou a terra; ele preparou os céus com a inteligência.", "destaque": "O SENHOR com sabedoria fundou a terra"},
  {"livro": "JHN", "capitulo": 1, "versiculo": 1, "reference": "João 1:1", "text": "No princípio era a Palavra, e a Palavra estava junto de Deus, e a Palavra era Deus.", "destaque": "a Palavra era Deus"},
  {"livro": "JAS", "capitulo": 3, "versiculo": 17, "reference": "Tiago 3:17", "text": "Mas a sabedoria do alto é primeiramente pura, depois pacífica, moderada, tratável, cheia de misericórdia e de bons frutos, imparcial e sem hipocrisia.", "destaque": "a sabedoria do alto"},
  {"livro": "PSA", "capitulo": 119, "versiculo": 89, "reference": "Salmos 119:89", "text": "Para sempre, SENHOR, tua palavra permanece nos céus.", "destaque": "tua palavra permanece nos céus"},
  {"livro": "PRO", "capitulo": 8, "versiculo": 11, "reference": "Provérbios 8:11", "text": "Porque a sabedoria é melhor do que rubis; e todas as coisas desejáveis nem sequer podem ser comparadas a ela.", "destaque": "a sabedoria é melhor do que rubis"},
  {"livro": "ISA", "capitulo": 55, "versiculo": 11, "reference": "Isaías 55:11", "text": "Assim também será minha palavra, que não voltará a mim vazia; ao contrário, ela fará o que me agrada, e cumprirá aquilo para que a enviei.", "destaque": "minha palavra, que não voltará a mim vazia"},
  {"livro": "1CO", "capitulo": 1, "versiculo": 25, "reference": "1 Coríntios 1:25", "text": "Porque a loucura de Deus é mais sábia que os seres humanos; e a fraqueza de Deus é mais forte que os seres humanos.", "destaque": "a loucura de Deus é mais sábia que os seres humanos"},
  {"livro": "PSA", "capitulo": 119, "versiculo": 130, "reference": "Salmos 119:130", "text": "A entrada de tuas palavras dá luz, dando entendimento aos simples.", "destaque": "A entrada de tuas palavras dá luz"},
  {"livro": "PSA", "capitulo": 104, "versiculo": 24, "reference": "Salmos 104:24", "text": "Como são muitas as suas obras, SENHOR! Tu fizeste todas com sabedoria; a terra está cheia de teus bens.", "destaque": "Tu fizeste todas com sabedoria"},
  {"livro": "MAT", "capitulo": 24, "versiculo": 35, "reference": "Mateus 24:35", "text": "O céu e a terra passarão, mas minhas palavras de maneira nenhuma passarão.", "destaque": "minhas palavras de maneira nenhuma passarão"},
  {"livro": "PRO", "capitulo": 9, "versiculo": 10, "reference": "Provérbios 9:10", "text": "O temor ao SENHOR é o princípio da sabedoria; e o conhecimento dos santos é a prudência.", "destaque": "O temor ao SENHOR é o princípio da sabedoria"},
  {"livro": "JOS", "capitulo": 1, "versiculo": 8, "reference": "Josué 1:8", "text": "O livro desta lei nunca se apartará de tua boca: antes de dia e de noite meditarás nele, para que guardes e faças conforme tudo o que nele está escrito: porque então farás prosperar teu caminho, e tudo te sairá bem.", "destaque": "de dia e de noite meditarás nele"},
  {"livro": "JER", "capitulo": 10, "versiculo": 12, "reference": "Jeremias 10:12", "text": "Mas o SENHOR é aquele que fez a terra com seu poder, que preparou o mundo com sua sabedoria, e estendeu os céus com seu entendimento.", "destaque": "preparou o mundo com sua sabedoria"},
  {"livro": "PSA", "capitulo": 119, "versiculo": 11, "reference": "Salmos 119:11", "text": "Guardei a tua palavra em meu coração, para eu não pecar contra ti.", "destaque": "Guardei a tua palavra em meu coração"},
  {"livro": "ISA", "capitulo": 55, "versiculo": 9, "reference": "Isaías 55:9", "text": "Porque tal como os céus são mais altos que a terra, assim também meus caminhos são mais altos que vossos caminhos, e meus pensamentos mais altos que vossos pensamentos.", "destaque": "meus pensamentos mais altos que vossos pensamentos"},
  {"livro": "2TI", "capitulo": 3, "versiculo": 16, "reference": "2 Timóteo 3:16", "text": "Toda a Escritura é divinamente inspirada e proveitosa para ensinar, para mostrar erros, para corrigir, e para instruir na justiça;", "destaque": "Toda a Escritura é divinamente inspirada"},
  {"livro": "PRO", "capitulo": 16, "versiculo": 16, "reference": "Provérbios 16:16", "text": "Obter sabedoria é tão melhor do que o ouro! E obter sabedoria é mais excelente do que a prata.", "destaque": "tão melhor do que o ouro"},
  {"livro": "JHN", "capitulo": 6, "versiculo": 63, "reference": "João 6:63", "text": "O Espírito é o que vivifica, a carne para nada aproveita; as palavras que eu vos digo são espírito e são vida.", "destaque": "são espírito e são vida"},
  {"livro": "PSA", "capitulo": 147, "versiculo": 5, "reference": "Salmos 147:5", "text": "O nosso Senhor é grande e muito poderoso; seu entendimento é incomensurável.", "destaque": "seu entendimento é incomensurável"},
  {"livro": "PSA", "capitulo": 12, "versiculo": 6, "reference": "Salmos 12:6", "text": "As palavras do SENHOR são palavras puras, como prata refinada em forno de barro, purificada sete vezes.", "destaque": "como prata refinada"},
  {"livro": "DAN", "capitulo": 2, "versiculo": 20, "reference": "Daniel 2:20", "text": "Daniel falou, e disse: Bendito seja o nome de Deus para todo o sempre! Porque a ele pertence a sabedoria e o poder.", "destaque": "a ele pertence a sabedoria e o poder"},
  {"livro": "ROM", "capitulo": 10, "versiculo": 17, "reference": "Romanos 10:17", "text": "Portanto, a fé vem pelo ouvir, e o ouvir pela palavra de Deus.", "destaque": "o ouvir pela palavra de Deus"},
  {"livro": "PRO", "capitulo": 3, "versiculo": 13, "reference": "Provérbios 3:13", "text": "Bem-aventurado o homem que encontra sabedoria, e o homem que ganha conhecimento.", "destaque": "Bem-aventurado o homem que encontra sabedoria"},
  {"livro": "JER", "capitulo": 23, "versiculo": 29, "reference": "Jeremias 23:29", "text": "Por acaso não é minha palavra como o fogo? diz o SENHOR, E como um martelo que esmigalha a pedra?", "destaque": "minha palavra como o fogo"},
  {"livro": "1CO", "capitulo": 1, "versiculo": 24, "reference": "1 Coríntios 1:24", "text": "Porém aos que são chamados, tanto judeus como gregos, Cristo é poder de Deus e sabedoria de Deus.", "destaque": "poder de Deus e sabedoria de Deus"},
  {"livro": "PSA", "capitulo": 119, "versiculo": 97, "reference": "Salmos 119:97", "text": "Ah, como eu amo a tua lei! O dia todo eu medito nela.", "destaque": "como eu amo a tua lei"},
  {"livro": "JAS", "capitulo": 1, "versiculo": 5, "reference": "Tiago 1:5", "text": "Se algum de vós tem falta de sabedoria, peça a Deus, que concede generosamente a todos sem repreender, e lhe será dada.", "destaque": "peça a Deus, que concede generosamente a todos"},
  {"livro": "JHN", "capitulo": 17, "versiculo": 17, "reference": "João 17:17", "text": "Santifica-os em tua verdade; tua palavra é a verdade.", "destaque": "tua palavra é a verdade"},
  {"livro": "ISA", "capitulo": 28, "versiculo": 29, "reference": "Isaías 28:29", "text": "Até isto procede do SENHOR dos exércitos. Ele é maravilhoso em conselhos, e grande em sabedoria.", "destaque": "maravilhoso em conselhos, e grande em sabedoria"},
  {"livro": "PRO", "capitulo": 30, "versiculo": 5, "reference": "Provérbios 30:5", "text": "Toda palavra de Deus é pura; é escudo para os que nele confiam.", "destaque": "Toda palavra de Deus é pura"},
  {"livro": "JOB", "capitulo": 28, "versiculo": 28, "reference": "Jó 28:28", "text": "E disse ao homem: Eis que o temor ao Senhor é a sabedoria, e o desviar-se do mal é a inteligência.", "destaque": "o temor ao Senhor é a sabedoria"},
  {"livro": "PSA", "capitulo": 119, "versiculo": 162, "reference": "Salmos 119:162", "text": "Eu me alegro em tua palavra, tal como alguém que encontra um grande tesouro.", "destaque": "encontra um grande tesouro"},
  {"livro": "COL", "capitulo": 3, "versiculo": 16, "reference": "Colossenses 3:16", "text": "A palavra de Cristo habite abundantemente em vós com toda sabedoria, ensinando-vos e advertindo-vos uns aos outros; e cantai ao Senhor com salmos, hinos, e cânticos espirituais, com graça no vosso coração.", "destaque": "habite abundantemente em vós"},
  {"livro": "PSA", "capitulo": 19, "versiculo": 8, "reference": "Salmos 19:8", "text": "Os preceitos do SENHOR são corretos, e alegram ao coração; o mandamento do SENHOR é puro, e ilumina aos olhos.", "destaque": "alegram ao coração"},
  {"livro": "PRO", "capitulo": 4, "versiculo": 7, "reference": "Provérbios 4:7", "text": "O principal é a sabedoria; adquire sabedoria, e acima de tudo o que adquirires, adquire entendimento.", "destaque": "O principal é a sabedoria"},
  {"livro": "JHN", "capitulo": 8, "versiculo": 31, "reference": "João 8:31", "text": "Dizia, pois, Jesus aos judeus que criam nele: Se vós permanecerdes em minha palavra, verdadeiramente sereis meus discípulos.", "destaque": "Se vós permanecerdes em minha palavra"},
  {"livro": "PSA", "capitulo": 111, "versiculo": 10, "reference": "Salmos 111:10", "text": "O temor ao SENHOR é o princípio da sabedoria; inteligentes são todos o que isto praticam. O louvor a ele dura para sempre.", "destaque": "o princípio da sabedoria"},
  {"livro": "MAT", "capitulo": 7, "versiculo": 24, "reference": "Mateus 7:24", "text": "Portanto todo o que ouve estas minhas palavras e as pratica, eu o compararei ao homem prudente, que construiu sua casa sobre a rocha.", "destaque": "construiu sua casa sobre a rocha"},
  {"livro": "PSA", "capitulo": 119, "versiculo": 98, "reference": "Salmos 119:98", "text": "Ela me faz mais sábio do que meus inimigos por meio de teus mandamentos, porque ela está sempre comigo.", "destaque": "me faz mais sábio"},
  {"livro": "PSA", "capitulo": 119, "versiculo": 72, "reference": "Salmos 119:72", "text": "Melhor para mim é a lei de tua boca, do que milhares de peças de ouro ou prata.", "destaque": "do que milhares de peças de ouro ou prata"},
  {"livro": "EPH", "capitulo": 1, "versiculo": 17, "reference": "Efésios 1:17", "text": "Oro para que o Deus de nosso Senhor Jesus Cristo, o Pai glorioso, vos dê o Espírito de sabedoria e de revelação no conhecimento dele;", "destaque": "o Espírito de sabedoria e de revelação"},
  {"livro": "LUK", "capitulo": 11, "versiculo": 28, "reference": "Lucas 11:28", "text": "Mas ele disse: Antes bem-aventurados os que ouvem a palavra de Deus, e a guardam.", "destaque": "os que ouvem a palavra de Deus, e a guardam"},
  {"livro": "2TI", "capitulo": 3, "versiculo": 15, "reference": "2 Timóteo 3:15", "text": "e que desde tua infância conheceste as Sagradas Escrituras, que podem te fazer sábio para a salvação pela fé em Cristo Jesus.", "destaque": "podem te fazer sábio para a salvação"},
  {"livro": "PSA", "capitulo": 33, "versiculo": 4, "reference": "Salmos 33:4", "text": "Porque a palavra do SENHOR é correta; e todas suas obras são fiéis.", "destaque": "a palavra do SENHOR é correta"},
  {"livro": "HEB", "capitulo": 11, "versiculo": 3, "reference": "Hebreus 11:3", "text": "Pela fé entendemos que o universo foi aprontado pela palavra de Deus, de maneira que as coisas que se veem não foram feitas de algo visível.", "destaque": "o universo foi aprontado pela palavra de Deus"},
  {"livro": "PSA", "capitulo": 119, "versiculo": 18, "reference": "Salmos 119:18", "text": "Abre meus olhos, para que eu veja as maravilhas de tua lei.", "destaque": "as maravilhas de tua lei"},
  {"livro": "JHN", "capitulo": 6, "versiculo": 68, "reference": "João 6:68", "text": "Respondeu-lhe pois Simão Pedro: Senhor, a quem iremos? Tu tens as palavras da vida eterna;", "destaque": "Tu tens as palavras da vida eterna"},
  {"livro": "PSA", "capitulo": 19, "versiculo": 10, "reference": "Salmos 19:10", "text": "São mais desejáveis que ouro, mais do que muito ouro fino; e mais doces que o mel, e o licor de seus favos.", "destaque": "mais doces que o mel"},
  {"livro": "DEU", "capitulo": 30, "versiculo": 14, "reference": "Deuteronômio 30:14", "text": "Porque muito próxima de ti está a palavra, em tua boca e em teu coração, para que a cumpras.", "destaque": "em tua boca e em teu coração"},
  {"livro": "PSA", "capitulo": 119, "versiculo": 114, "reference": "Salmos 119:114", "text": "Tu és meu refúgio e meu escudo; eu espero em tua palavra.", "destaque": "eu espero em tua palavra"},
  {"livro": "1PE", "capitulo": 1, "versiculo": 23, "reference": "1 Pedro 1:23", "text": "visto que nascestes de novo, não de semente que perece, mas sim imperecível, pela viva palavra de Deus, que permanece para sempre.", "destaque": "viva palavra de Deus, que permanece para sempre"},
];

/** Lista usada antes de INICIO: mantém certas as reflexões guardadas e os links já enviados. */
const ANTERIORES: VersoDoDia[] = [
  {
    "livro": "PSA",
    "capitulo": 119,
    "versiculo": 105,
    "reference": "Salmos 119:105",
    "text": "Tua palavra é lâmpada para meus pés e luz para meu caminho."
  },
  {
    "livro": "JHN",
    "capitulo": 3,
    "versiculo": 16,
    "reference": "João 3:16",
    "text": "Porque Deus amou ao mundo de tal maneira, que deu o seu Filho unigênito; para que todo aquele que nele crê não pereça, mas tenha a vida eterna."
  },
  {
    "livro": "PHP",
    "capitulo": 4,
    "versiculo": 13,
    "reference": "Filipenses 4:13",
    "text": "Posso todas as coisas em Cristo que me fortalece."
  },
  {
    "livro": "PRO",
    "capitulo": 3,
    "versiculo": 5,
    "reference": "Provérbios 3:5",
    "text": "Confia no SENHOR com todo o teu coração; e não te apoies em teu próprio entendimento."
  },
  {
    "livro": "ISA",
    "capitulo": 41,
    "versiculo": 10,
    "reference": "Isaías 41:10",
    "text": "Não temas, porque eu estou contigo; não te assombres, porque eu sou teu Deus. Eu te fortaleço, te ajudo, e te sustento com a minha mão direita de justiça."
  },
  {
    "livro": "MAT",
    "capitulo": 11,
    "versiculo": 28,
    "reference": "Mateus 11:28",
    "text": "Vinde a mim todos vós que estais cansados e sobrecarregados, e eu vos farei descansar."
  },
  {
    "livro": "ROM",
    "capitulo": 8,
    "versiculo": 28,
    "reference": "Romanos 8:28",
    "text": "E sabemos que todas as coisas juntamente contribuem para o bem daqueles que amam a Deus, dos que são chamados segundo o seu propósito."
  },
  {
    "livro": "PSA",
    "capitulo": 23,
    "versiculo": 1,
    "reference": "Salmos 23:1",
    "text": "O SENHOR é meu pastor, nada me faltará."
  },
  {
    "livro": "JOS",
    "capitulo": 1,
    "versiculo": 9,
    "reference": "Josué 1:9",
    "text": "Olha que te mando que te esforces e sejas valente: não temas nem desmaies, porque o SENHOR teu Deus será contigo onde quer que fores."
  },
  {
    "livro": "MAT",
    "capitulo": 6,
    "versiculo": 33,
    "reference": "Mateus 6:33",
    "text": "Mas buscai primeiramente o Reino de Deus e a sua justiça, e todas estas coisas vos serão acrescentadas."
  },
  {
    "livro": "JHN",
    "capitulo": 14,
    "versiculo": 6,
    "reference": "João 14:6",
    "text": "Jesus lhe disse: Eu sou o caminho, e a verdade, e a vida. Ninguém vem ao Pai, a não ser por mim."
  },
  {
    "livro": "PSA",
    "capitulo": 46,
    "versiculo": 1,
    "reference": "Salmos 46:1",
    "text": "Deus é nosso refúgio e força; socorro oportuno nas angústias."
  },
  {
    "livro": "2TI",
    "capitulo": 3,
    "versiculo": 16,
    "reference": "2 Timóteo 3:16",
    "text": "Toda a Escritura é divinamente inspirada e proveitosa para ensinar, para mostrar erros, para corrigir, e para instruir na justiça;"
  },
  {
    "livro": "HEB",
    "capitulo": 11,
    "versiculo": 1,
    "reference": "Hebreus 11:1",
    "text": "Ora, a fé é a certeza das coisas que se esperam, e a prova das coisas que não se veem."
  },
  {
    "livro": "JAS",
    "capitulo": 1,
    "versiculo": 5,
    "reference": "Tiago 1:5",
    "text": "Se algum de vós tem falta de sabedoria, peça a Deus, que concede generosamente a todos sem repreender, e lhe será dada.",
    "destaque": "peça a Deus, que concede generosamente a todos"
  },
  {
    "livro": "1PE",
    "capitulo": 5,
    "versiculo": 7,
    "reference": "1 Pedro 5:7",
    "text": "lançando sobre ele toda a vossa ansiedade; porque ele tem cuidado de vós."
  },
  {
    "livro": "PSA",
    "capitulo": 37,
    "versiculo": 5,
    "reference": "Salmos 37:5",
    "text": "Entrega o teu caminho ao SENHOR; confia nele, e ele agirá,"
  },
  {
    "livro": "JER",
    "capitulo": 29,
    "versiculo": 11,
    "reference": "Jeremias 29:11",
    "text": "Porque eu sei os pensamentos que penso quanto a vós, diz o SENHOR, pensamentos de paz, e não de mal, para vos dar um futuro com esperança."
  },
  {
    "livro": "ROM",
    "capitulo": 12,
    "versiculo": 2,
    "reference": "Romanos 12:2",
    "text": "E não vos conformeis com a presente era; mas transformai-vos pela renovação da vossa mentalidade, para que experimenteis qual seja a boa, agradável, e perfeita vontade de Deus."
  },
  {
    "livro": "GAL",
    "capitulo": 5,
    "versiculo": 22,
    "reference": "Gálatas 5:22",
    "text": "Mas o fruto do Espírito é: amor, alegria, paz, paciência, benignidade, bondade, fidelidade,"
  },
  {
    "livro": "EPH",
    "capitulo": 2,
    "versiculo": 8,
    "reference": "Efésios 2:8",
    "text": "Porque pela graça sois salvos, por meio da fé; e isto não vem de vós; é dom de Deus;"
  },
  {
    "livro": "1JN",
    "capitulo": 1,
    "versiculo": 9,
    "reference": "1 João 1:9",
    "text": "Se confessarmos nossos pecados, ele é fiel e justo para nos perdoar os pecados e nos purificar de toda injustiça."
  },
  {
    "livro": "PSA",
    "capitulo": 34,
    "versiculo": 8,
    "reference": "Salmos 34:8",
    "text": "Experimentai, e vede que o SENHOR é bom; bem-aventurado é o homem que confia nele."
  },
  {
    "livro": "LAM",
    "capitulo": 3,
    "versiculo": 22,
    "reference": "Lamentações 3:22",
    "text": "É pelas bondades do SENHOR que não somos consumidos, porque suas misericórdias não têm fim."
  },
  {
    "livro": "MIC",
    "capitulo": 6,
    "versiculo": 8,
    "reference": "Miqueias 6:8",
    "text": "Ele já declarou a ti, ó ser humano, o que é bom; e que mais o SENHOR pede de ti, a não ser fazer o que é justo, amar a bondade, e andar humildemente com teu Deus?"
  },
  {
    "livro": "MAT",
    "capitulo": 5,
    "versiculo": 16,
    "reference": "Mateus 5:16",
    "text": "Assim brilhe vossa luz diante das pessoas, para que vejam vossas boas obras, e glorifiquem ao vosso Pai, que está nos céus."
  },
  {
    "livro": "JHN",
    "capitulo": 15,
    "versiculo": 5,
    "reference": "João 15:5",
    "text": "Eu sou a videira, vós sois os ramos; quem está em mim, e eu nele, esse dá muito fruto; porque sem mim nada podeis fazer."
  },
  {
    "livro": "COL",
    "capitulo": 3,
    "versiculo": 16,
    "reference": "Colossenses 3:16",
    "text": "A palavra de Cristo habite abundantemente em vós com toda sabedoria, ensinando-vos e advertindo-vos uns aos outros; e cantai ao Senhor com salmos, hinos, e cânticos espirituais, com graça no vosso coração."
  },
  {
    "livro": "PSA",
    "capitulo": 1,
    "versiculo": 2,
    "reference": "Salmos 1:2",
    "text": "Mas sim, que tem seu prazer na Lei do SENHOR; e medita em sua Lei de dia e de noite."
  },
  {
    "livro": "ISA",
    "capitulo": 40,
    "versiculo": 31,
    "reference": "Isaías 40:31",
    "text": "Mas os que confiam no SENHOR renovarão as forças, subirão com asas como águias; correrão, e não se cansarão; caminharão, e não se fatigarão."
  },
  {
    "livro": "DEU",
    "capitulo": 31,
    "versiculo": 8,
    "reference": "Deuteronômio 31:8",
    "text": "E o SENHOR é o que vai diante de ti; ele será contigo, não te deixará, nem te desamparará; não temas, nem te intimides."
  }
];

/** Até este dia ler o versículo era a missão diária; as reflexões antigas citam o do dia. */
export const FIM_DA_MISSAO_DO_VERSICULO = '2026-12-28';

const numero = (dia: string) => Math.floor(Date.parse(dia) / 86_400_000);

/** @param dia yyyy-mm-dd */
export const versoDoDia = (dia: string): VersoDoDia => dia < INICIO ? ANTERIORES[numero(dia) % ANTERIORES.length] : VERSOS[(numero(dia) - numero(INICIO)) % VERSOS.length];

/** Texto em três partes: antes, grifo e depois. */
export function partesDoVerso({ text, destaque }: VersoDoDia): [string, string, string] {
  const i = destaque ? text.indexOf(destaque) : -1;
  return i < 0 ? [text, '', ''] : [text.slice(0, i), destaque!, text.slice(i + destaque!.length)];
}
