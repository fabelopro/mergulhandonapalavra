// Versículos da missão diária, texto da Bíblia Livre (CC BY 3.0 BR). A lista gira por dia.
export interface VersoDoDia { livro: string; capitulo: number; versiculo: number; reference: string; text: string }

const VERSOS: VersoDoDia[] = [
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
    "text": "Se algum de vós tem falta de sabedoria, peça a Deus, que concede generosamente a todos sem repreender, e lhe será dada."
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

/** @param dia yyyy-mm-dd */
export const versoDoDia = (dia: string): VersoDoDia => VERSOS[Math.floor(Date.parse(dia) / 86_400_000) % VERSOS.length];
