/** Traduções com licença aberta, todas inteiras no app. Arquivos em public/biblia/PASTA, gerados por ferramentas/versoes.py. */
export interface Versao { id: string; pasta: string; nome: string; sigla: string; credito: string }

export const VERSOES: Versao[] = [
  { id: 'livre', pasta: '', nome: 'Bíblia Livre', sigla: 'BLIVRE', credito: 'Bíblia Livre, © 2018 Diego Santos, Mario Sérgio e Marco Teles. CC BY 3.0 BR.' },
  { id: 'bpm', pasta: 'bpm/', nome: 'Portuguesa Mundial', sigla: 'BPM', credito: 'Bíblia Portuguesa Mundial, eBible.org. Domínio público.' },
  { id: 'nbv', pasta: 'nbv/', nome: 'Nova Bíblia Viva', sigla: 'ONBV', credito: 'Biblica® Open Nova Bíblia Viva™, © 2007, 2010 Biblica, Inc. CC BY-SA 4.0. O original está disponível de graça em www.biblica.com e open.bible.' },
  { id: 'arc', pasta: 'arc/', nome: 'Almeida Corrigida 1911', sigla: 'ARC 1911', credito: 'Almeida Revista e Corrigida, 1911, com a ortografia atualizada por RomuloCSR. Domínio público.' },
];
export const versaoDe = (id: string | null | undefined): Versao => VERSOES.find((v) => v.id === id) ?? VERSOES[0];
