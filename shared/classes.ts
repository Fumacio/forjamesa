// Clases y razas de quinta edición: datos de juego para fichas, rasgos automáticos y miniaturas.
// Los textos son resúmenes propios de las reglas.
import type { Ability, Character } from './types.ts';
import type { MiniLook } from './miniLook.ts';
import type { HbTrait } from './homebrew.ts';
import { abilityMod } from './rules.ts';

export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export interface ClassInfo {
  id: string;
  name: string;
  hitDie: number;
  saves: [Ability, Ability];
  spellAbility?: Ability;
  /** completo, medio (paladín), artífice (medio redondeando arriba) o pacto (brujo). */
  caster?: 'completo' | 'medio' | 'artifice' | 'pacto';
  prepares?: boolean; // prepara conjuros cada día (si no, los conoce)
  hb?: boolean; // homebrew de la campaña
  outfit?: string; // homebrew: clase cuya ropa lleva la mini
  features?: HbTrait[]; // homebrew: rasgos por nivel
}

export const CLASSES: ClassInfo[] = [
  { id: 'artifice', name: 'Artífice', hitDie: 8, saves: ['con', 'int'], spellAbility: 'int', caster: 'artifice', prepares: true },
  { id: 'barbaro', name: 'Bárbaro', hitDie: 12, saves: ['str', 'con'] },
  { id: 'bardo', name: 'Bardo', hitDie: 8, saves: ['dex', 'cha'], spellAbility: 'cha', caster: 'completo' },
  { id: 'brujo', name: 'Brujo', hitDie: 8, saves: ['wis', 'cha'], spellAbility: 'cha', caster: 'pacto' },
  { id: 'clerigo', name: 'Clérigo', hitDie: 8, saves: ['wis', 'cha'], spellAbility: 'wis', caster: 'completo', prepares: true },
  { id: 'druida', name: 'Druida', hitDie: 8, saves: ['int', 'wis'], spellAbility: 'wis', caster: 'completo', prepares: true },
  { id: 'explorador', name: 'Explorador', hitDie: 10, saves: ['str', 'dex'], spellAbility: 'wis', caster: 'medio' },
  { id: 'guerrero', name: 'Guerrero', hitDie: 10, saves: ['str', 'con'] },
  { id: 'hechicero', name: 'Hechicero', hitDie: 6, saves: ['con', 'cha'], spellAbility: 'cha', caster: 'completo' },
  { id: 'mago', name: 'Mago', hitDie: 6, saves: ['int', 'wis'], spellAbility: 'int', caster: 'completo', prepares: true },
  { id: 'monje', name: 'Monje', hitDie: 8, saves: ['str', 'dex'] },
  { id: 'paladin', name: 'Paladín', hitDie: 10, saves: ['wis', 'cha'], spellAbility: 'cha', caster: 'medio', prepares: true },
  { id: 'picaro', name: 'Pícaro', hitDie: 8, saves: ['dex', 'int'] },
];
export const CLASS_BY_ID = new Map(CLASSES.map((c) => [c.id, c]));

/** «Monje», «Guerrero 5 / Mago 3» -> clases con nivel. */
export function classLevels(ch: Pick<Character, 'className' | 'level'>): { name: string; level: number }[] {
  const parts = ch.className.split(/[/+,]/).map((x) => x.trim()).filter(Boolean);
  const out: { name: string; level: number }[] = [];
  for (const p of parts) {
    const n = norm(p).replace('ranger', 'explorador').replace('rogue', 'picaro').replace('warlock', 'brujo');
    const cls = CLASSES.find((c) => n.includes(c.id));
    if (cls) out.push({ name: cls.id, level: Number(/\d+/.exec(n)?.[0]) || (parts.length > 1 ? Math.max(1, Math.floor(ch.level / parts.length)) : ch.level) });
  }
  return out;
}
export const levelIn = (ch: Pick<Character, 'className' | 'level'>, id: string) => classLevels(ch).find((c) => c.name === id)?.level ?? 0;

const FULL = [[2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1]];

/** Espacios de conjuro que corresponden a la clase y el nivel. */
export function defaultSlots(ch: Pick<Character, 'className' | 'level'>): number[] {
  let lv = 0;
  let pact: number[] = [];
  const list = classLevels(ch);
  for (const { name, level } of list) {
    const kind = CLASS_BY_ID.get(name)?.caster;
    if (kind === 'completo') lv += level;
    else if (kind === 'medio') lv += list.length > 1 ? Math.floor(level / 2) : level < 2 ? 0 : Math.ceil(level / 2);
    else if (kind === 'artifice') lv += Math.ceil(level / 2);
    else if (kind === 'pacto') {
      pact = Array(9).fill(0);
      pact[Math.min(5, Math.ceil(level / 2)) - 1] = level >= 17 ? 4 : level >= 11 ? 3 : level >= 2 ? 2 : 1;
    }
  }
  const base = lv ? FULL[Math.min(20, lv) - 1] : [];
  return Array.from({ length: 9 }, (_, i) => (base[i] ?? 0) + (pact[i] ?? 0));
}

export interface RaceInfo {
  id: string;
  name: string;
  speed: number;
  size?: 'Pequeño';
  bonus: string;
  traits: [name: string, text: string][];
  hb?: boolean; // homebrew de la campaña
  body?: string; // homebrew: raza cuyo cuerpo usa la mini
  look?: MiniLook;
  darkvision?: number;
  hbTraits?: HbTrait[];
}

const DARK = ['Visión en la oscuridad', 'Ves en la penumbra como con luz y en la oscuridad como en penumbra hasta 60 pies.'] as [string, string];
const DARK120 = ['Visión en la oscuridad superior', 'Como visión en la oscuridad, pero hasta 120 pies.'] as [string, string];
const FEY = ['Ancestro feérico', 'Ventaja contra ser hechizado; la magia no te duerme.'] as [string, string];
const TRANCE = ['Trance', 'Descansas en 4 horas de meditación en vez de dormir.'] as [string, string];

export const RACES: RaceInfo[] = [
  { id: 'humano-alternativo', name: 'Humano (alternativo)', speed: 30, bonus: '+1 a dos características', traits: [['Versátil', 'Una dote y una habilidad a tu elección.']] },
  { id: 'humano', name: 'Humano', speed: 30, bonus: '+1 a todo', traits: [['Idioma adicional', 'Hablas un idioma más.']] },
  { id: 'alto-elfo', name: 'Alto elfo', speed: 30, bonus: '+2 DES, +1 INT', traits: [DARK, FEY, TRANCE, ['Sentidos agudos', 'Competencia en Percepción.'], ['Truco', 'Conoces un truco de mago.']] },
  { id: 'elfo-de-los-bosques', name: 'Elfo de los bosques', speed: 35, bonus: '+2 DES, +1 SAB', traits: [DARK, FEY, TRANCE, ['Sentidos agudos', 'Competencia en Percepción.'], ['Máscara de la espesura', 'Puedes esconderte con la mera cobertura ligera de la naturaleza.']] },
  { id: 'elfo-oscuro', name: 'Elfo oscuro (drow)', speed: 30, bonus: '+2 DES, +1 CAR', traits: [DARK120, FEY, TRANCE, ['Sensibilidad a la luz solar', 'Desventaja en ataques y Percepción visual bajo el sol.'], ['Magia drow', 'Luces danzantes; luego fuego feérico y oscuridad una vez al día.']] },
  { id: 'elfo', name: 'Elfo', speed: 30, bonus: '+2 DES', traits: [DARK, FEY, TRANCE, ['Sentidos agudos', 'Competencia en Percepción.']] },
  { id: 'enano-de-las-colinas', name: 'Enano de las colinas', speed: 25, bonus: '+2 CON, +1 SAB', traits: [DARK, ['Resistencia enana', 'Ventaja contra veneno y resistencia a su daño.'], ['Dureza enana', '+1 PG máximo por nivel.'], ['Afinidad con la piedra', 'Doble competencia en Historia sobre obras de piedra.']] },
  { id: 'enano-de-las-montanas', name: 'Enano de las montañas', speed: 25, bonus: '+2 CON, +2 FUE', traits: [DARK, ['Resistencia enana', 'Ventaja contra veneno y resistencia a su daño.'], ['Entrenamiento con armadura', 'Competencia con armadura ligera e intermedia.'], ['Afinidad con la piedra', 'Doble competencia en Historia sobre obras de piedra.']] },
  { id: 'enano', name: 'Enano', speed: 25, bonus: '+2 CON', traits: [DARK, ['Resistencia enana', 'Ventaja contra veneno y resistencia a su daño.'], ['Afinidad con la piedra', 'Doble competencia en Historia sobre obras de piedra.']] },
  { id: 'mediano', name: 'Mediano', speed: 25, size: 'Pequeño', bonus: '+2 DES', traits: [['Afortunado (mediano)', 'Repites los 1 naturales en ataques, pruebas y salvaciones.'], ['Valiente', 'Ventaja contra ser asustado.'], ['Agilidad de mediano', 'Pasas por el espacio de criaturas más grandes.']] },
  { id: 'gnomo', name: 'Gnomo', speed: 25, size: 'Pequeño', bonus: '+2 INT', traits: [DARK, ['Astucia gnoma', 'Ventaja en salvaciones de INT, SAB y CAR contra magia.']] },
  { id: 'semielfo', name: 'Semielfo', speed: 30, bonus: '+2 CAR, +1 a otras dos', traits: [DARK, FEY, ['Versatilidad con habilidades', 'Competencia en dos habilidades.']] },
  { id: 'semiorco', name: 'Semiorco', speed: 30, bonus: '+2 FUE, +1 CON', traits: [DARK, ['Amenazador', 'Competencia en Intimidar.'], ['Aguante incansable', 'Al caer a 0 PG te quedas en 1. Una vez por descanso largo.'], ['Ataques salvajes', 'En un crítico cuerpo a cuerpo tiras un dado de daño más.']] },
  { id: 'draconido', name: 'Dracónido', speed: 30, bonus: '+2 FUE, +1 CAR', traits: [['Arma de aliento', 'Cono de 15 pies o línea de 30. Daño de tu linaje; la mitad si superan la salvación.'], ['Resistencia dracónica', 'Resistencia al tipo de daño de tu linaje.']] },
  { id: 'tiefling', name: 'Tiefling', speed: 30, bonus: '+2 CAR, +1 INT', traits: [DARK, ['Resistencia infernal', 'Resistencia al fuego.'], ['Legado infernal', 'Taumaturgia; luego reprensión infernal y oscuridad una vez al día.']] },
  { id: 'tabaxi', name: 'Tabaxi', speed: 30, bonus: '+2 DES, +1 CAR', traits: [DARK, ['Agilidad felina', 'Duplicas tu velocidad este turno. Se recupera en un turno sin moverte.'], ['Garras de gato', 'Trepas 20 pies; tus garras hacen 1d4 cortante.'], ['Talento felino', 'Competencia en Percepción y Sigilo.']] },
  { id: 'goliat', name: 'Goliat', speed: 30, bonus: '+2 FUE, +1 CON', traits: [['Resistencia de la piedra', 'Reacción: reduces el daño en 1d12 + CON. Una vez por descanso.'], ['Complexión poderosa', 'Cuentas como Grande para cargar.'], ['Nacido en la montaña', 'Aguantas la altitud y el frío.']] },
  { id: 'aasimar', name: 'Aasimar', speed: 30, bonus: '+2 CAR', traits: [DARK, ['Manos curativas', 'Acción: curas a quien toques tantos PG como tu nivel. Una vez por descanso largo.'], ['Resistencia celestial', 'Resistencia a daño necrótico y radiante.'], ['Portador de la luz', 'Conoces el truco luz.']] },
  { id: 'genasi', name: 'Genasí', speed: 30, bonus: '+2 CON', traits: [['Legado elemental', 'Magia y resistencia de tu elemento.']] },
  { id: 'firbolg', name: 'Firbolg', speed: 30, bonus: '+2 SAB, +1 FUE', traits: [['Paso oculto', 'Acción adicional: invisible hasta tu próximo turno o hasta atacar. Una vez por descanso.'], ['Complexión poderosa', 'Cuentas como Grande para cargar.'], ['Habla con bestias y hojas', 'Te haces entender por animales y plantas.']] },
  { id: 'kenku', name: 'Kenku', speed: 30, bonus: '+2 DES, +1 SAB', traits: [['Mimetismo', 'Imitas sonidos y voces que oíste.'], ['Falsificador experto', 'Ventaja para copiar escritura y artesanía.']] },
  { id: 'kobold', name: 'Kóbold', speed: 30, size: 'Pequeño', bonus: '+2 DES', traits: [DARK, ['Tácticas de manada', 'Ventaja si un aliado está a 5 pies del objetivo.'], ['Sensibilidad a la luz solar', 'Desventaja en ataques y Percepción visual bajo el sol.']] },
  { id: 'hobgoblin', name: 'Hobgoblin', speed: 30, bonus: '+2 CON, +1 INT', traits: [DARK, ['Salvar las apariencias', 'Si fallas, sumas +1 por aliado cercano (máx. 5). Una vez por descanso.']] },
  { id: 'goblin', name: 'Goblin', speed: 30, size: 'Pequeño', bonus: '+2 DES, +1 CON', traits: [DARK, ['Escapada ágil', 'Te retiras o escondes como acción adicional.'], ['Furia del pequeño', 'Daño extra igual a tu nivel contra alguien más grande. Una vez por descanso.']] },
  { id: 'osgo', name: 'Osgo (bugbear)', speed: 30, bonus: '+2 FUE, +1 DES', traits: [DARK, ['Brazos largos', '+5 pies de alcance cuerpo a cuerpo en tu turno.'], ['Ataque sorpresa', '+2d6 a quien aún no actuó en el combate.']] },
  { id: 'orco', name: 'Orco', speed: 30, bonus: '+2 FUE, +1 CON', traits: [DARK, ['Agresivo', 'Acción adicional: te mueves tu velocidad hacia un enemigo.'], ['Complexión poderosa', 'Cuentas como Grande para cargar.']] },
  { id: 'hombre-lagarto', name: 'Hombre lagarto', speed: 30, bonus: '+2 CON, +1 SAB', traits: [['Armadura natural', 'CA 13 + DES sin armadura.'], ['Mandíbulas hambrientas', 'Acción adicional: mordisco que te da PG temporales. Una vez por descanso.'], ['Contener la respiración', 'Hasta 15 minutos.']] },
  { id: 'triton', name: 'Tritón', speed: 30, bonus: '+1 FUE, CON y CAR', traits: [['Anfibio', 'Respiras aire y agua; nadas 30 pies.'], ['Guardián de las profundidades', 'Resistencia al frío.']] },
  { id: 'tortuga', name: 'Tortuga (tortle)', speed: 30, bonus: '+2 FUE, +1 SAB', traits: [['Caparazón', 'CA 17 fija.'], ['Defensa del caparazón', 'Acción: te metes en el caparazón, +4 CA.']] },
  { id: 'aarakocra', name: 'Aarakocra', speed: 25, bonus: '+2 DES, +1 SAB', traits: [['Vuelo', 'Vuelas 50 pies sin armadura media o pesada.'], ['Garras', '1d4 cortante.']] },
  { id: 'cambiante', name: 'Cambiante', speed: 30, bonus: '+2 CAR', traits: [['Cambiar de forma', 'Acción: cambias tu aspecto y tu voz.']] },
  { id: 'forjado', name: 'Forjado (warforged)', speed: 30, bonus: '+2 CON, +1 a otra', traits: [['Resistencia construida', 'Ventaja contra veneno; no comes, bebes ni respiras.'], ['Protección integrada', '+1 CA.']] },
  { id: 'minotauro', name: 'Minotauro', speed: 30, bonus: '+2 FUE, +1 CON', traits: [['Cuernos', '1d6 perforante.'], ['Embestida', 'Tras esprintar 20 pies, atacas con los cuernos como acción adicional.']] },
  { id: 'satiro', name: 'Sátiro', speed: 35, bonus: '+2 CAR, +1 DES', traits: [['Resistencia mágica', 'Ventaja en salvaciones contra conjuros.'], ['Embestida con cuernos', '1d4 contundente.']] },
];

/** Raza de la lista que corresponde a un texto libre de la ficha. */
export function raceInfo(text: string): RaceInfo | undefined {
  const n = norm(text).replace('drow', 'elfo oscuro').replace('halfling', 'mediano').replace('bugbear', 'osgo').replace('warforged', 'forjado').replace('tortle', 'tortuga').replace('variante', 'alternativo').replace('dragonborn', 'draconido');
  const words = n.split(/[^a-z]+/).filter((w) => w.length > 2 && !['los', 'las', 'del'].includes(w));
  let best: RaceInfo | undefined;
  let score = 0;
  for (const r of RACES) {
    const rw = norm(r.name).split(/[^a-z]+/).filter((w) => w.length > 2 && !['los', 'las', 'del'].includes(w));
    const hit = rw.filter((w) => words.includes(w)).length;
    const s = hit * 10 - rw.length;
    if (hit && s > score) {
      best = r;
      score = s;
    }
  }
  return best;
}

/** Conjuros que puede preparar al día (0 = no prepara: los conoce). */
export function preparedLimit(ch: Pick<Character, 'className' | 'level' | 'abilities' | 'preparedMax'>): number {
  if (ch.preparedMax) return ch.preparedMax;
  let n = 0;
  for (const { name, level } of classLevels(ch)) {
    const c = CLASS_BY_ID.get(name);
    if (c?.prepares && c.spellAbility) n += Math.max(1, abilityMod(ch.abilities[c.spellAbility]) + (c.caster === 'completo' ? level : Math.floor(level / 2)));
  }
  return n;
}
