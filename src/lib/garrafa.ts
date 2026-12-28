/**
 * Missão secreta do dia: a mesma Palavra, um destinatário diferente. A lista
 * gira por dia e só aparece quando a pessoa abre a garrafa.
 */
export interface Garrafa { para: string; dica: string }

const GARRAFAS: Garrafa[] = [
  { para: 'alguém que anda calado', dica: 'Pense em quem sumiu das conversas. Mande sem cobrar resposta.' },
  { para: 'quem ora por você', dica: 'Hoje é a sua vez de lembrar dessa pessoa.' },
  { para: 'alguém da sua família', dica: 'De preferência, quem você não procura há mais tempo.' },
  { para: 'quem está começando algo novo', dica: 'Trabalho, casa, estudo ou casamento. Todo começo pede coragem.' },
  { para: 'um amigo de infância', dica: 'Um nome já veio à cabeça, não veio? É esse.' },
  { para: 'alguém que está cansado', dica: 'Você sabe quem é. Uma palavra curta já alivia.' },
  { para: 'quem te ensinou algo importante', dica: 'Professor, líder, avó, chefe. Conte que você lembrou.' },
  { para: 'alguém que ainda não conhece Jesus', dica: 'Sem discurso. Só a Palavra e o seu carinho.' },
  { para: 'um colega de trabalho', dica: 'Aquele com quem você só fala de trabalho.' },
  { para: 'quem está esperando uma resposta', dica: 'Exame, emprego, porta que não abre. Espere junto.' },
  { para: 'alguém com quem você se desentendeu', dica: 'Pode ser o primeiro passo. Mande só se for de coração.' },
  { para: 'seu grupo da célula', dica: 'Uma mensagem alcança todo mundo de uma vez.' },
  { para: 'quem está longe de casa', dica: 'Outra cidade ou outro país. A Palavra chega antes do abraço.' },
  { para: 'alguém que te fez sorrir esta semana', dica: 'Devolva a alegria.' },
  { para: 'quem cuida de outra pessoa', dica: 'Mãe de bebê, enfermeiro, filho de pais idosos. Quem cuida também precisa.' },
  { para: 'alguém que faltou no último encontro', dica: 'Mostre que a ausência foi sentida, sem cobrança.' },
  { para: 'seu líder ou pastor', dica: 'Quem sempre entrega a Palavra raramente recebe uma.' },
  { para: 'um vizinho', dica: 'Mora perto e quase não conversa com você.' },
  { para: 'quem fez aniversário há pouco', dica: 'O parabéns passou, a Palavra fica.' },
  { para: 'a última pessoa que te mandou mensagem', dica: 'Abra a conversa e surpreenda.' },
  { para: 'alguém por quem você tem orado', dica: 'Conte que o nome dessa pessoa está nas suas orações.' },
];

export const garrafaDoDia = (dia: string): Garrafa => GARRAFAS[Math.floor(Date.parse(dia) / 86_400_000) % GARRAFAS.length];
