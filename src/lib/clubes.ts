/** Tipos de clube. Cada um tem uma ilustração em public/clubes; a liderança pode trocar por uma imagem própria. */
export const TIPOS_DE_CLUBE = { celula: 'Célula', negocios: 'Negócios', estudo: 'Estudo bíblico', ministerio: 'Ministério' } as const;
export type TipoDeClube = keyof typeof TIPOS_DE_CLUBE;
export const capaDoTipo = (tipo?: string | null) => `/clubes/${tipo && tipo in TIPOS_DE_CLUBE ? tipo : 'estudo'}.webp`;
