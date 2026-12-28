/**
 * Capítulos de demonstração da Bíblia Livre (texto público, CC BY).
 * A carga completa (31.102 versículos, capítulo a capítulo via MySQL)
 * entra na etapa do banco — ver docs/complemento/biblia-strong.
 * ARA/NVI/ARC/NAA: somente "em licenciamento", sem texto.
 */

export interface BibleChapter {
  book: string;
  chapter: number;
  verses: string[];
}

export const TRANSLATIONS = [
  { id: 'blivre', label: 'Bíblia Livre', available: true },
  { id: 'ara', label: 'ARA', available: false },
  { id: 'nvi', label: 'NVI', available: false },
  { id: 'arc', label: 'ARC', available: false },
  { id: 'naa', label: 'NAA', available: false },
] as const;

export const DEMO_CHAPTERS: BibleChapter[] = [
  {
    book: 'Salmos',
    chapter: 1,
    verses: [
      'Feliz é o homem que não segue o conselho dos perversos, não se detém no caminho dos pecadores, nem se assenta na roda dos zombadores.',
      'Mas o seu prazer está na lei do SENHOR, e na sua lei medita de dia e de noite.',
      'Ele é como uma árvore plantada junto a correntes de águas, que dá o seu fruto no tempo certo, e cuja folha não murcha; tudo o que ele faz prospera.',
      'Os perversos não são assim; são como a palha que o vento espalha.',
      'Por isso os perversos não se levantarão no juízo, nem os pecadores na congregação dos justos.',
      'Porque o SENHOR conhece o caminho dos justos, mas o caminho dos perversos perecerá.',
    ],
  },
  {
    book: 'Salmos',
    chapter: 23,
    verses: [
      'O SENHOR é o meu pastor; nada me faltará.',
      'Ele me faz descansar em pastos verdes; guia-me junto às águas tranquilas.',
      'Ele restaura a minha alma; guia-me pelas veredas da justiça por amor do seu nome.',
      'Ainda que eu ande pelo vale da sombra da morte, não temerei mal nenhum, porque tu estás comigo; a tua vara e o teu cajado me consolam.',
      'Prepares uma mesa diante de mim, na presença dos meus adversários; unges a minha cabeça com óleo, e o meu cálice transborda.',
      'Certamente a bondade e a misericórdia me seguirão todos os dias da minha vida, e habitarei na casa do SENHOR para sempre.',
    ],
  },
  {
    book: 'João',
    chapter: 1,
    verses: [
      'No princípio era a Palavra, e a Palavra estava com Deus, e a Palavra era Deus.',
      'Ele estava no princípio com Deus.',
      'Todas as coisas foram feitas por meio dele, e sem ele nada do que foi feito se fez.',
      'Nele estava a vida, e a vida era a luz dos homens.',
      'A luz brilha nas trevas, e as trevas não a venceram.',
      'Houve um homem enviado por Deus, cujo nome era João.',
      'Ele veio como testemunha, para dar testemunho da luz, a fim de que todos cressem por meio dele.',
      'Ele não era a luz, mas veio para dar testemunho da luz.',
      'A verdadeira luz, que ilumina todo homem, estava chegando ao mundo.',
      'Ele estava no mundo, e o mundo foi feito por meio dele, mas o mundo não o conheceu.',
      'Ele veio para os seus, e os seus não o receberam.',
      'Mas a todos quantos o receberam, deu-lhes o poder de se tornarem filhos de Deus, aos que creem no seu nome.',
      'Os quais não nasceram do sangue, nem da vontade da carne, nem da vontade do homem, mas de Deus.',
      'E a Palavra se fez carne e habitou entre nós, cheia de graça e de verdade; e vimos a sua glória, glória como a do Filho único do Pai.',
    ],
  },
];

export const DAILY_VERSE = {
  text: 'Ele é como uma árvore plantada junto a correntes de águas, que dá o seu fruto no tempo certo.',
  reference: 'Salmo 1:3',
};
