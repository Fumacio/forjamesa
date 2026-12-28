import type { Abilities, Ability } from './types.ts';

export const ABILITY_IDS: Ability[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export const ABILITY_LABEL: Record<Ability, string> = {
  str: 'FUE',
  dex: 'DES',
  con: 'CON',
  int: 'INT',
  wis: 'SAB',
  cha: 'CAR',
};

export const ABILITY_NAME: Record<Ability, string> = {
  str: 'Fuerza',
  dex: 'Destreza',
  con: 'Constitución',
  int: 'Inteligencia',
  wis: 'Sabiduría',
  cha: 'Carisma',
};

export const abilityMod = (score: number) => Math.floor((score - 10) / 2);
export const proficiencyBonus = (level: number) => 2 + Math.floor((Math.max(1, level) - 1) / 4);

export const SKILLS: { id: string; name: string; ability: Ability }[] = [
  { id: 'acrobacias', name: 'Acrobacias', ability: 'dex' }, { id: 'arcanos', name: 'Arcanos', ability: 'int' },
  { id: 'atletismo', name: 'Atletismo', ability: 'str' }, { id: 'enganar', name: 'Engañar', ability: 'cha' },
  { id: 'historia', name: 'Historia', ability: 'int' }, { id: 'interpretacion', name: 'Interpretación', ability: 'cha' },
  { id: 'intimidar', name: 'Intimidar', ability: 'cha' }, { id: 'investigacion', name: 'Investigación', ability: 'int' },
  { id: 'juego_de_manos', name: 'Juego de manos', ability: 'dex' }, { id: 'medicina', name: 'Medicina', ability: 'wis' },
  { id: 'naturaleza', name: 'Naturaleza', ability: 'int' }, { id: 'percepcion', name: 'Percepción', ability: 'wis' },
  { id: 'perspicacia', name: 'Perspicacia', ability: 'wis' }, { id: 'persuasion', name: 'Persuasión', ability: 'cha' },
  { id: 'religion', name: 'Religión', ability: 'int' }, { id: 'sigilo', name: 'Sigilo', ability: 'dex' },
  { id: 'supervivencia', name: 'Supervivencia', ability: 'wis' }, { id: 'trato_con_animales', name: 'Trato con animales', ability: 'wis' },
];

export const skillBonus = (c: { abilities: Abilities; level: number; skills?: Record<string, number> }, id: string) => {
  const s = SKILLS.find((x) => x.id === id);
  return s ? abilityMod(c.abilities[s.ability]) + Math.floor((c.skills?.[id] ?? 0) * proficiencyBonus(c.level)) : 0;
};

export const defaultAbilities = (): Abilities => ({ str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 });

export interface ConditionInfo {
  name: string;
  icon: string;
  desc: string;
}

export const CONDITIONS: ConditionInfo[] = [
  { name: 'Agarrado', icon: '🤝', desc: 'Velocidad 0 mientras dure el agarre.' },
  { name: 'Apresado', icon: '⛓️', desc: 'Velocidad 0; ataques contra él con ventaja; sus ataques y salvaciones de DES con desventaja.' },
  { name: 'Asustado', icon: '😱', desc: 'Desventaja en pruebas y ataques mientras vea la fuente; no puede acercarse a ella.' },
  { name: 'Aturdido', icon: '💫', desc: 'Incapacitado; falla salvaciones de FUE y DES; ataques contra él con ventaja.' },
  { name: 'Cegado', icon: '🙈', desc: 'Falla pruebas que requieran vista; sus ataques con desventaja, contra él con ventaja.' },
  { name: 'Derribado', icon: '🛌', desc: 'Solo puede arrastrarse; ataques cuerpo a cuerpo contra él con ventaja.' },
  { name: 'Ensordecido', icon: '🙉', desc: 'No oye; falla pruebas que requieran oído.' },
  { name: 'Envenenado', icon: '🤢', desc: 'Desventaja en tiradas de ataque y pruebas de característica.' },
  { name: 'Hechizado', icon: '💖', desc: 'No puede atacar a quien lo hechizó; este tiene ventaja social.' },
  { name: 'Incapacitado', icon: '🚫', desc: 'No puede realizar acciones ni reacciones.' },
  { name: 'Inconsciente', icon: '💤', desc: 'Incapacitado y derribado; los golpes a 1,5 m son críticos.' },
  { name: 'Invisible', icon: '👻', desc: 'Sus ataques con ventaja, contra él con desventaja.' },
  { name: 'Paralizado', icon: '🧊', desc: 'Incapacitado; falla salvaciones de FUE y DES; golpes a 1,5 m son críticos.' },
  { name: 'Petrificado', icon: '🗿', desc: 'Convertido en piedra; resistencia a todo daño.' },
  { name: 'Concentración', icon: '🎯', desc: 'Mantiene un conjuro; salvación de CON al recibir daño (CD 10 o la mitad del daño).' },
  { name: 'Agotamiento', icon: '🥵', desc: 'Penalizadores acumulativos por nivel de agotamiento.' },
  { name: 'Bendecido', icon: '✨', desc: '+1d4 a ataques y salvaciones.' },
  { name: 'Borroso', icon: '🌫️', desc: 'Los ataques contra él tienen desventaja.' },
  { name: 'Iluminado', icon: '🔆', desc: 'Los ataques contra él tienen ventaja; no puede ser invisible.' },
  { name: 'Imagen múltiple', icon: '👥', desc: 'Sus duplicados pueden recibir los golpes en su lugar.' },
  { name: 'Santuario', icon: '🕊️', desc: 'Quien lo ataque debe superar antes una salvación de SAB.' },
  { name: 'Esquivando', icon: '🌀', desc: 'Ataques contra él con desventaja; ventaja en salvaciones de DES.' },
  { name: 'Furia', icon: '🔥', desc: 'Ventaja en pruebas y salvaciones de FUE, daño extra cuerpo a cuerpo y resistencia a daño contundente, cortante y perforante.' },
  { name: 'Escondido', icon: '🥷', desc: 'Su próximo ataque tiene ventaja; deja de estarlo al atacar.' },
  { name: 'Ayudado', icon: '🫱', desc: 'Ventaja en su próximo ataque o prueba.' },
  { name: 'Inspirado', icon: '🎵', desc: 'Puede sumar el dado de inspiración a una tirada.' },
  { name: 'Marcado', icon: '🎯', desc: 'Marca del cazador / maldición: 1d6 más en cada golpe de quien lo marcó.' },
  { name: 'Perdición', icon: '🥀', desc: '-1d4 a ataques y salvaciones.' },
  { name: 'Escudo', icon: '🛡️', desc: '+5 a la CA hasta su próximo turno e inmune a proyectil mágico.' },
  { name: 'Protegido', icon: '🔰', desc: '+2 a la CA.' },
  { name: 'Armadura de mago', icon: '🧥', desc: 'CA 13 + DES si no lleva armadura mejor.' },
  { name: 'Acelerado', icon: '⏩', desc: 'Doble velocidad, +2 a la CA, ventaja en salvaciones de DES y una acción más (un solo golpe, esprintar, retirarse…).' },
  { name: 'Ralentizado', icon: '🐌', desc: 'Media velocidad, -2 a la CA y a DES, sin reacciones, y acción o adicional, no las dos.' },
  { name: 'Frenado', icon: '❄️', desc: '10 pies menos de velocidad.' },
  { name: 'Heroico', icon: '🦁', desc: 'No puede ser asustado y gana PG temporales al empezar cada turno.' },
  { name: 'Temerario', icon: '💢', desc: 'Sus ataques cuerpo a cuerpo y los que recibe tienen ventaja.' },
  { name: 'Quemado', icon: '🔥', desc: 'Calentar metal: quien lo lanzó puede volver a quemarlo como acción adicional.' },
  { name: 'Preparado', icon: '⏱️', desc: 'Dejó lista una acción: puede hacerla con su reacción antes de su próximo turno.' },
  { name: 'Carga elemental', icon: '⚡', desc: 'Su próximo golpe cuerpo a cuerpo suma 1d6 del elemento absorbido.' },
  { name: 'Piel pétrea', icon: '🪨', desc: 'Resistencia a daño contundente, cortante y perforante.' },
  { name: 'Piel robliza', icon: '🌳', desc: 'Su CA no baja de 16.' },
  { name: 'Veloz', icon: '👟', desc: '+10 pies de velocidad.' },
  { name: 'Libre', icon: '🕊️', desc: 'La magia no lo frena, paraliza ni apresa.' },
  { name: 'Escarcha', icon: '🧊', desc: 'Mientras tenga PG temporales, quien lo golpea cuerpo a cuerpo recibe daño de frío.' },
  { name: 'Escudo de fuego', icon: '🔥', desc: 'Quien lo golpea cuerpo a cuerpo se quema.' },
  { name: 'Golpe cargado', icon: '⚔️', desc: 'Su próximo impacto descarga un conjuro.' },
  { name: 'Favor divino', icon: '🌟', desc: 'Sus golpes con arma suman 1d4 radiante.' },
  { name: 'Arma mágica', icon: '🗡️', desc: 'Suma un bono mágico a ataque y daño con arma.' },
  { name: 'Resguardado', icon: '⛨', desc: 'Aberraciones, celestiales, elementales, feéricos, infernales y muertos vivientes lo atacan con desventaja.' },
  { name: 'Guarda mortal', icon: '💛', desc: 'La primera vez que caería a 0 PG se queda en 1.' },
  { name: 'Esperanzado', icon: '🌅', desc: 'Ventaja en salvaciones de SAB y recibe la curación al máximo.' },
  { name: 'Previsión', icon: '👁️', desc: 'Ventaja en ataques y salvaciones; lo atacan con desventaja.' },
  { name: 'Visión nocturna', icon: '🌙', desc: 'Ve en la oscuridad hasta 60 pies.' },
  { name: 'Debilitado', icon: '🥴', desc: 'Sus golpes con arma hacen la mitad de daño.' },
  { name: 'Confundido', icon: '❓', desc: 'Al empezar su turno tira 1d10: con 8 o menos no elige qué hacer.' },
  { name: 'Maldito', icon: '🕯️', desc: 'Quien lo maldijo le hace 1d8 necrótico más.' },
  { name: 'En llamas', icon: '🔥', desc: 'Se quema al final de cada turno hasta superar la salvación.' },
  { name: 'Electrizado', icon: '⚡', desc: 'Unido a un rayo: quien lo lanzó puede mantener la descarga.' },
  { name: 'Volando', icon: '🪽', desc: 'Vuela a 60 pies.' },
  { name: 'Desterrado', icon: '🌀', desc: 'Está en otro plano: no actúa ni puede recibir ataques.' },
];

// Umbrales de PX por personaje (fácil, medio, difícil, mortal) — reglas 5e 2014.
const XP_THRESHOLDS: [number, number, number, number][] = [
  [25, 50, 75, 100], [50, 100, 150, 200], [75, 150, 225, 400], [125, 250, 375, 500],
  [250, 500, 750, 1100], [300, 600, 900, 1400], [350, 750, 1100, 1700], [450, 900, 1400, 2100],
  [550, 1100, 1600, 2400], [600, 1200, 1900, 2800], [800, 1600, 2400, 3600], [1000, 2000, 3000, 4500],
  [1100, 2200, 3400, 5100], [1250, 2500, 3800, 5700], [1400, 2800, 4300, 6400], [1600, 3200, 4800, 7200],
  [2000, 3900, 5900, 8800], [2100, 4200, 6300, 9500], [2400, 4900, 7300, 10900], [2800, 5700, 8500, 12700],
];

export function encounterMultiplier(monsterCount: number): number {
  if (monsterCount <= 0) return 0;
  if (monsterCount === 1) return 1;
  if (monsterCount === 2) return 1.5;
  if (monsterCount <= 6) return 2;
  if (monsterCount <= 10) return 2.5;
  if (monsterCount <= 14) return 3;
  return 4;
}

export type Difficulty = 'Trivial' | 'Fácil' | 'Medio' | 'Difícil' | 'Mortal';

export function encounterDifficulty(partyLevels: number[], monsterXp: number[]) {
  const thresholds = [0, 0, 0, 0];
  for (const lvl of partyLevels) {
    const row = XP_THRESHOLDS[Math.min(20, Math.max(1, lvl)) - 1];
    row.forEach((v, i) => (thresholds[i] += v));
  }
  const baseXp = monsterXp.reduce((a, b) => a + b, 0);
  const adjusted = Math.round(baseXp * encounterMultiplier(monsterXp.length));
  let difficulty: Difficulty = 'Trivial';
  if (partyLevels.length && adjusted > 0) {
    if (adjusted >= thresholds[3]) difficulty = 'Mortal';
    else if (adjusted >= thresholds[2]) difficulty = 'Difícil';
    else if (adjusted >= thresholds[1]) difficulty = 'Medio';
    else if (adjusted >= thresholds[0]) difficulty = 'Fácil';
  }
  return { baseXp, adjusted, thresholds, difficulty };
}

export const TOKEN_COLORS = ['#e0a84f', '#5fa8ff', '#6fd08c', '#e86a6a', '#b48cff', '#ff9f5a', '#4fd1c5', '#f06fb4', '#c9c9c9'];

export const SIZE_CELLS: Record<string, number> = {
  Diminuto: 1,
  Pequeño: 1,
  Mediano: 1,
  Grande: 2,
  Enorme: 3,
  Gargantuesco: 4,
};
