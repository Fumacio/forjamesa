// Aspecto propio de la miniatura 3D de un personaje: retoca el cuerpo de su raza y la ropa de su clase.

export interface MiniLook {
  skin?: string;
  hair?: string;
  hairStyle?: 'corto' | 'largo' | 'cresta' | 'mono' | 'alborotado' | 'rastas' | 'ninguno';
  beard?: string;
  beardStyle?: 'larga' | 'corta' | 'trenzada';
  eyes?: string;
  glow?: boolean;
  ears?: 'punta' | 'chica' | 'gato' | 'ancha' | 'vaca';
  belly?: string;
  stripes?: string;
  stripesGlow?: boolean;
  horns?: string; // color de los cuernos
  scale?: number;
  width?: number;
  bulk?: number;
  outfit?: string; // clase cuya ropa lleva (artifice, mago…)
  dye?: string; // color de la tela
  plain?: boolean; // sin los accesorios típicos de la clase (capucha, yelmo, martillo…)
  hat?: boolean; // false = sin sombrero ni yelmo
  hood?: string; // capucha caída sobre los hombros, de este color
  scarf?: string;
  coat?: string; // abrigo largo
  goggles?: 'ojos' | 'frente' | 'visor';
  weapon?: 'pistola' | 'pistolas' | 'arco' | 'baston' | 'daga' | 'dagas' | 'hacha' | 'martillo';
  weaponColor?: string;
  weaponGlow?: boolean;
  gem?: string; // gema del bastón
  handFx?: string; // llama mágica en la mano libre
  earring?: string;
  amulet?: string;
  spikes?: string; // púas en los hombros
  feathers?: string; // hombreras de plumas
  cape?: string; // capa larga y rasgada a la espalda
  pauldrons?: string; // hombreras de metal con púas
  chestplate?: string; // peto de metal
  quiver?: string; // carcaj a la espalda
  arrows?: string; // plumas de las flechas
  gauntlets?: string; // guanteletes grandes
  gauntletGlow?: string; // vetas encendidas de los guanteletes
  thirdEye?: string; // ojo en la frente
  cracks?: string; // grietas encendidas en la piel
  scars?: string; // cicatrices
  wraps?: string; // vendas de cuero en antebrazos y piernas
}

const COLOR = /^#[0-9a-f]{6}$/i;
const ENUMS: Record<string, string[]> = {
  hairStyle: ['corto', 'largo', 'cresta', 'mono', 'alborotado', 'rastas', 'ninguno'],
  beardStyle: ['larga', 'corta', 'trenzada'],
  ears: ['punta', 'chica', 'gato', 'ancha', 'vaca'],
  goggles: ['ojos', 'frente', 'visor'],
  weapon: ['pistola', 'pistolas', 'arco', 'baston', 'daga', 'dagas', 'hacha', 'martillo'],
};
const COLORS = ['skin', 'hair', 'beard', 'eyes', 'belly', 'stripes', 'horns', 'dye', 'hood', 'scarf', 'coat', 'weaponColor', 'gem', 'handFx', 'earring', 'amulet', 'spikes', 'feathers', 'cape', 'pauldrons', 'chestplate', 'quiver', 'arrows', 'gauntlets', 'gauntletGlow', 'thirdEye', 'cracks', 'scars', 'wraps'];
const FLAGS = ['glow', 'stripesGlow', 'plain', 'hat', 'weaponGlow'];
const NUMS: Record<string, [number, number]> = { scale: [0.4, 1.6], width: [0.6, 1.6], bulk: [0.7, 1.5] };

/** Deja solo campos conocidos y valores válidos (viene del cliente). */
export function cleanLook(raw: unknown): MiniLook | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const src = raw as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of COLORS) if (typeof src[k] === 'string' && COLOR.test(src[k] as string)) out[k] = src[k];
  for (const k of FLAGS) if (typeof src[k] === 'boolean') out[k] = src[k];
  for (const [k, list] of Object.entries(ENUMS)) if (list.includes(src[k] as string)) out[k] = src[k];
  for (const [k, [lo, hi]] of Object.entries(NUMS)) if (typeof src[k] === 'number' && Number.isFinite(src[k])) out[k] = Math.min(hi, Math.max(lo, src[k] as number));
  if (typeof src.outfit === 'string' && /^[a-z]{3,12}$/.test(src.outfit)) out.outfit = src.outfit;
  return Object.keys(out).length ? (out as MiniLook) : undefined;
}
