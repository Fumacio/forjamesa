// Aspecto propio de la miniatura 3D de un personaje: retoca el cuerpo de su raza y la ropa de su clase.

/** Armas que puede llevar la mini: [id, nombre, grupo]. */
export const WEAPONS = [
  ['garrote', 'Garrote', 'Sencillas cuerpo a cuerpo'],
  ['daga', 'Daga', 'Sencillas cuerpo a cuerpo'],
  ['gran-garrote', 'Gran garrote', 'Sencillas cuerpo a cuerpo'],
  ['hacha-mano', 'Hacha de mano', 'Sencillas cuerpo a cuerpo'],
  ['jabalina', 'Jabalina', 'Sencillas cuerpo a cuerpo'],
  ['martillo-ligero', 'Martillo ligero', 'Sencillas cuerpo a cuerpo'],
  ['maza', 'Maza', 'Sencillas cuerpo a cuerpo'],
  ['baculo', 'Bastón de combate', 'Sencillas cuerpo a cuerpo'],
  ['hoz', 'Hoz', 'Sencillas cuerpo a cuerpo'],
  ['lanza', 'Lanza', 'Sencillas cuerpo a cuerpo'],
  ['ballesta-ligera', 'Ballesta ligera', 'Sencillas a distancia'],
  ['dardo', 'Dardo', 'Sencillas a distancia'],
  ['arco-corto', 'Arco corto', 'Sencillas a distancia'],
  ['honda', 'Honda', 'Sencillas a distancia'],
  ['hacha', 'Hacha de batalla', 'Marciales cuerpo a cuerpo'],
  ['mangual', 'Mangual', 'Marciales cuerpo a cuerpo'],
  ['guja', 'Guja', 'Marciales cuerpo a cuerpo'],
  ['gran-hacha', 'Gran hacha', 'Marciales cuerpo a cuerpo'],
  ['mandoble', 'Espadón', 'Marciales cuerpo a cuerpo'],
  ['alabarda', 'Alabarda', 'Marciales cuerpo a cuerpo'],
  ['lanza-caballeria', 'Lanza de caballería', 'Marciales cuerpo a cuerpo'],
  ['espada-larga', 'Espada larga', 'Marciales cuerpo a cuerpo'],
  ['gran-martillo', 'Gran martillo', 'Marciales cuerpo a cuerpo'],
  ['lucero', 'Lucero del alba', 'Marciales cuerpo a cuerpo'],
  ['pica', 'Pica', 'Marciales cuerpo a cuerpo'],
  ['estoque', 'Estoque', 'Marciales cuerpo a cuerpo'],
  ['cimitarra', 'Cimitarra', 'Marciales cuerpo a cuerpo'],
  ['espada-corta', 'Espada corta', 'Marciales cuerpo a cuerpo'],
  ['tridente', 'Tridente', 'Marciales cuerpo a cuerpo'],
  ['pico-guerra', 'Pico de guerra', 'Marciales cuerpo a cuerpo'],
  ['martillo', 'Martillo de guerra', 'Marciales cuerpo a cuerpo'],
  ['latigo', 'Látigo', 'Marciales cuerpo a cuerpo'],
  ['cerbatana', 'Cerbatana', 'Marciales a distancia'],
  ['ballesta-mano', 'Ballesta de mano', 'Marciales a distancia'],
  ['ballesta-pesada', 'Ballesta pesada', 'Marciales a distancia'],
  ['arco', 'Arco largo', 'Marciales a distancia'],
  ['red', 'Red', 'Marciales a distancia'],
  ['pistola', 'Pistola', 'Otras'],
  ['pistolas', 'Dos pistolas', 'Otras'],
  ['dagas', 'Dos dagas', 'Otras'],
  ['baston', 'Bastón mágico con gema', 'Otras'],
] as const;
export type WeaponId = (typeof WEAPONS)[number][0];

/** Armas que se pueden llevar en la otra mano (de una mano). */
export const OFFHAND: readonly WeaponId[] = ['garrote', 'daga', 'hacha-mano', 'jabalina', 'martillo-ligero', 'maza', 'hoz', 'dardo', 'hacha', 'mangual', 'espada-larga', 'lucero', 'estoque', 'cimitarra', 'espada-corta', 'pico-guerra', 'martillo', 'latigo', 'ballesta-mano', 'red', 'pistola'];

/** Armaduras de D&D: [id, nombre, tipo]. */
export const ARMORS = [
  ['acolchada', 'Acolchada', 'Ligera'],
  ['cuero', 'De cuero', 'Ligera'],
  ['tachonado', 'De cuero tachonado', 'Ligera'],
  ['pieles', 'De pieles', 'Intermedia'],
  ['camisote', 'Camisote de mallas', 'Intermedia'],
  ['escamas', 'Cota de escamas', 'Intermedia'],
  ['coraza', 'Coraza', 'Intermedia'],
  ['media', 'Semiplacas', 'Intermedia'],
  ['anillas', 'Cota de anillas', 'Pesada'],
  ['mallas', 'Cota de mallas', 'Pesada'],
  ['bandas', 'Bandas', 'Pesada'],
  ['placas', 'Placas', 'Pesada'],
] as const;
export type ArmorId = (typeof ARMORS)[number][0];

/** Dibujo propio subido al servidor. */
export const DRAWING_URL = /^\/uploads\/[A-Za-z0-9_-]{6,40}\.png$/;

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
  weapon?: WeaponId;
  offhand?: WeaponId; // arma en la otra mano
  shield?: string; // escudo en el brazo izquierdo
  armor?: ArmorId;
  armorColor?: string;
  drawing?: string; // mini dibujada: imagen sobre la base, sin cuerpo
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
  weapon: WEAPONS.map((w) => w[0]),
  offhand: [...OFFHAND],
  armor: ARMORS.map((a) => a[0]),
};
const COLORS = ['skin', 'hair', 'beard', 'eyes', 'belly', 'stripes', 'horns', 'dye', 'hood', 'scarf', 'coat', 'weaponColor', 'gem', 'handFx', 'earring', 'amulet', 'spikes', 'feathers', 'cape', 'pauldrons', 'chestplate', 'quiver', 'arrows', 'gauntlets', 'gauntletGlow', 'thirdEye', 'cracks', 'scars', 'wraps', 'shield', 'armorColor'];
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
  if (typeof src.drawing === 'string' && DRAWING_URL.test(src.drawing)) out.drawing = src.drawing;
  if (typeof src.outfit === 'string' && /^[a-z]{3,12}$/.test(src.outfit)) out.outfit = src.outfit;
  return Object.keys(out).length ? (out as MiniLook) : undefined;
}
