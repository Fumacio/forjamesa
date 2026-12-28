// Economía del turno: acción, acción adicional, reacción, movimiento y alcance. La usan el servidor
// (para validar) y la barra de acciones (para mostrar qué queda y por qué algo no se puede hacer).
import type { Campaign, Character, Monster, Token, TurnState } from './types.ts';
import { classLevels, levelIn, norm } from './classes.ts';
import { abilityMod, proficiencyBonus } from './rules.ts';
import { findMonster } from './srd.ts';
import { pathCost } from './zones.ts';
import { readAction } from './monsterActions.ts';

export type Cost = 'accion' | 'adicional' | 'reaccion' | 'libre';
export const COST_LABEL: Record<Cost, string> = { accion: 'Acción', adicional: 'Adicional', reaccion: 'Reacción', libre: 'Gratis' };

type Table = Pick<Campaign, 'characters' | 'monsters' | 'combat' | 'map' | 'tokens'>;

export const freshTurn = (): TurnState => ({
  action: false, bonus: false, reaction: false, moved: 0, extraMove: 0, extraActions: 0, attacks: 0, bonusAttacks: 0, attacked: false,
});
export const turnOf = (t: Token): TurnState => t.turn ?? freshTurn();

/** ¿Se aplican los límites a esta ficha? Solo en combate y si el DM no activó el modo libre. */
export const limited = (c: Pick<Campaign, 'combat'>, t: Token) => c.combat.active && t.inCombat && !c.combat.free;

export const INCAPACITATED = ['Incapacitado', 'Aturdido', 'Paralizado', 'Petrificado', 'Inconsciente', 'Desterrado'];
const IMMOBILE = ['Desterrado', 'Agarrado', 'Apresado', 'Aturdido', 'Paralizado', 'Petrificado', 'Inconsciente'];
const firstOf = (t: Token, names: string[]) => names.find((n) => t.conditions.includes(n));

export const monsterOf = (c: Pick<Campaign, 'monsters'>, t: Token): Monster | undefined =>
  t.kind === 'monster' ? findMonster(c.monsters, t.refId) : undefined;
export const characterOf = (c: Pick<Campaign, 'characters'>, t: Token): Character | undefined =>
  t.kind === 'pc' ? c.characters.find((x) => x.id === t.refId) : undefined;

/** «9 m», «40 pies» o «30» -> pies. */
export function parseFeet(text: string | number | undefined, fallback = 30): number {
  if (typeof text === 'number') return text;
  const m = /(\d+(?:[.,]\d+)?)\s*(m\b|metros?|pies|ft|')?/i.exec(text ?? '');
  if (!m) return fallback;
  const n = Number(m[1].replace(',', '.'));
  return /^m/i.test(m[2] ?? '') ? Math.round(n / 1.5) * 5 : n;
}

export function speedOf(c: Pick<Campaign, 'characters' | 'monsters'>, t: Token): number {
  if (firstOf(t, IMMOBILE) || (t.maxHp > 0 && t.hp <= 0)) return 0;
  const has = (n: string) => t.conditions.includes(n);
  let n = Math.max(baseSpeed(c, t), has('Volando') ? 60 : 0);
  if (has('Veloz')) n += 10;
  if (has('Acelerado')) n *= 2;
  if (has('Ralentizado')) n = Math.floor(n / 10) * 5;
  if (has('Frenado')) n = Math.max(0, n - 10);
  return n;
}

function baseSpeed(c: Pick<Campaign, 'characters' | 'monsters'>, t: Token): number {
  const ch = characterOf(c, t);
  if (ch) return ch.speed;
  const m = monsterOf(c, t);
  if (!m) return 30;
  // «3 m, volar 18 m»: vale la mejor entre caminar y volar; nadar o cavar, solo si no camina
  const [walk, ...rest] = m.speed.split(',');
  const best = Math.max(parseFeet(walk), ...rest.filter((x) => /volar/i.test(x)).map((x) => parseFeet(x)));
  return best || Math.max(0, ...rest.map((x) => parseFeet(x)));
}

/** Pies que le quedan por moverse en este turno. */
export function movementLeft(c: Pick<Campaign, 'characters' | 'monsters'>, t: Token): number {
  const s = speedOf(c, t);
  if (!s) return 0;
  const turn = turnOf(t);
  return Math.max(0, s + turn.extraMove - turn.moved);
}

/** Arrastrarse estando derribado cuesta el doble. */
export const moveFactor = (t: Token) => (t.conditions.includes('Derribado') ? 2 : 1);

/** Distancia en pies entre dos fichas, contando casillas de borde a borde. */
export function distanceFeet(a: Pick<Token, 'x' | 'y' | 'size'>, b: Pick<Token, 'x' | 'y' | 'size'>, feet: number) {
  const gap = (p: number, ps: number, q: number, qs: number) => Math.max(0, q - (p + ps) + 1, p - (q + qs) + 1);
  return Math.max(gap(a.x, a.size, b.x, b.size), gap(a.y, a.size, b.y, b.size)) * feet;
}

export const isFoe = (t: Pick<Token, 'kind' | 'ally'>) => t.kind === 'monster' && !t.ally;
export const sideOf = (t: Pick<Token, 'kind' | 'ally'>) => (isFoe(t) ? 'enemigo' : 'aliado');

/** Motivo por el que la ficha no puede gastar ese recurso ahora (null = puede). */
export function whyNot(c: Pick<Campaign, 'combat'>, t: Token, cost: Cost): string | null {
  if (!limited(c, t) || cost === 'libre') return null;
  const bad = firstOf(t, INCAPACITATED);
  if (bad) return `${t.name} no puede actuar: está ${bad.toLowerCase()}`;
  if (t.maxHp > 0 && t.hp <= 0) return `${t.name} está a 0 PG`;
  const turn = turnOf(t);
  const slow = t.conditions.includes('Ralentizado');
  if (cost === 'reaccion') return turn.reaction ? `${t.name} ya gastó su reacción (la recupera al empezar su turno)` : slow ? `${t.name} está ralentizado: no tiene reacciones` : null;
  if (c.combat.turnTokenId !== t.id) return `No es el turno de ${t.name}`;
  if (slow && (cost === 'accion' ? turn.bonus : turn.action)) return `${t.name} está ralentizado: acción o adicional, no las dos`;
  if (cost === 'adicional') return turn.bonus ? `${t.name} ya gastó su acción adicional este turno` : null;
  return turn.action && turn.extraActions <= 0 ? `${t.name} ya gastó su acción este turno` : null;
}

/** Armas con las que se puede pelear a dos manos. */
const LIGHT = /\b(daga|espada corta|cimitarra|hacha de mano|martillo ligero|hoz|garrote|kukri|sai|kama|ligera|ligero)/;
export const isLight = (a: Pick<AttackOption, 'name' | 'reach'>) => LIGHT.test(norm(a.name)) && !/ballesta/.test(norm(a.name));

/** Acciones legendarias que le quedan hasta su próximo turno. */
export function legendLeft(m: Monster | undefined, t: Token): number {
  if (!m?.actions.some((a) => /legendaria/i.test(a.name))) return 0;
  return Math.max(0, Number(/(\d) acciones legendarias/i.exec(m.traits)?.[1] ?? 3) - (t.turn?.legend ?? 0));
}

/** Como `whyNot`, pero para un ataque: cuentan los golpes que quedan de la acción de atacar. */
export function whyNotAttack(c: Pick<Campaign, 'combat' | 'monsters' | 'characters'>, t: Token, cost: Cost, a?: AttackOption): string | null {
  if (t.summon?.calm) return `${t.name} no puede atacar`;
  if (!limited(c, t)) return null;
  const turn = turnOf(t);
  if (a?.legend) {
    if (c.combat.turnTokenId === t.id) return 'Las acciones legendarias se usan al final del turno de otra criatura';
    if (firstOf(t, INCAPACITATED) || t.hp <= 0) return `${t.name} no puede actuar`;
    return legendLeft(monsterOf(c, t), t) < a.legend ? `${t.name} no tiene acciones legendarias` : null;
  }
  if (a?.bonus && cost === 'accion') return `${a.name} se usa como acción adicional`;
  if (c.combat.turnTokenId === t.id && !firstOf(t, INCAPACITATED) && t.hp !== 0) {
    if (cost === 'accion' && turn.attacks > 0) return null;
    if (cost === 'adicional' && turn.bonusAttacks > 0) return null;
  }
  const why = whyNot(c, t, cost);
  if (why) return why;
  if (cost !== 'adicional' || a?.bonus) return null;
  if (!turn.attacked) return 'El ataque adicional exige haber atacado antes con la acción';
  if (!a) return null;
  // Artes marciales, dos armas ligeras o el rasgo que lo dé (ráfaga, frenesí…)
  const ch = characterOf(c, t);
  if (ch && levelIn(ch, 'monje') && a.reach <= 5 && (a.id === 'desarmado' || /desarmad|puñ/i.test(a.name))) return null;
  if (turn.light && isLight(a) && a.reach <= 10) return null;
  return 'Como acción adicional solo van un arma ligera (tras atacar con otra ligera), el golpe desarmado de un monje o lo que dé un rasgo';
}

const NUM: Record<string, number> = { un: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7 };

/** Golpes que da la acción de atacar. */
export function attacksPerAction(ch: Character | undefined, m: Monster | undefined): number {
  if (ch) {
    if (ch.attacksPerAction) return ch.attacksPerAction;
    let n = 1;
    for (const { name, level } of classLevels(ch)) {
      if (name === 'guerrero') n = Math.max(n, level >= 20 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1);
      else if (['barbaro', 'explorador', 'monje', 'paladin'].includes(name) && level >= 5) n = Math.max(n, 2);
    }
    if (n === 1 && ch.features?.some((f) => /^ataque adicional/i.test(f.name))) n = 2;
    return n;
  }
  if (!m) return 1;
  const text = [m.traits, ...m.actions.map((a) => `${a.name}: ${a.text}`)].join(' ');
  const found = /(?:multiataque|ataque múltiple)(?: \([^)]*\))?[:.]?\s*([^.]*)(\.[^.\n]*)?/i.exec(text);
  if (!found) return 1;
  const multi = found[1].toLowerCase();
  // «realiza tres ataques: uno con su mordisco y dos con sus garras» = 3
  if (/por cada cabeza/.test(multi)) return 5;
  const said = NUM[/(?:realizar?|hace) (\p{L}+) ataques?\b/u.exec(multi + (found[2] ?? '').toLowerCase())?.[1] ?? ''];
  if (said) return said + (/ataques con sus [^:]*(?: y uno con | y lleva a cabo un ataque )/.test(multi) ? 1 : 0);
  // «mordisco y dos garras» = 3; «dos espadas o dos arcos» = 2
  const option = multi.split(/ o |;/)[0];
  const total = option.split(/,| y /).reduce((a, part) => {
    const w = part.trim().split(/\s+/).find((x) => NUM[x] || /^\d$/.test(x));
    return a + (w ? (NUM[w] ?? Number(w)) : part.trim() ? 1 : 0);
  }, 0);
  return Math.max(2, Math.min(6, total));
}

const WEAPON_RANGE: [RegExp, number, number][] = [
  [/arco largo/, 150, 600], [/arco|ballesta ligera/, 80, 320], [/ballesta de mano/, 30, 120], [/ballesta/, 100, 400],
  [/lanzarrayos|lanzador de rayos/, 90, 300], [/honda/, 30, 120], [/dardo|cerbatana/, 20, 60], [/jabalina/, 30, 120],
  [/alabarda|guja|pica\b|latigo/, 10, 10],
];

/** Alcance normal y máximo (pies) de un ataque: del campo propio o del texto del monstruo. */
export function attackRange(a: { name?: string; range?: number; longRange?: number; text?: string }): { reach: number; max: number } {
  if (a.range) return { reach: a.range, max: Math.max(a.range, a.longRange ?? 0) };
  const text = a.text ?? '';
  if (!text) {
    const w = WEAPON_RANGE.find(([re]) => re.test(norm(a.name ?? '')));
    if (w) return { reach: w[1], max: w[2] };
  }
  const far = /(\d+(?:[.,]\d+)?)\s*\/\s*(\d+)\s*(m\b|pies)?/i.exec(text);
  if (far) {
    const u = far[3] ?? 'pies';
    return { reach: parseFeet(`${far[1]} ${u}`), max: parseFeet(`${far[2]} ${u}`) };
  }
  const near = /alcance\s*(?:de\s*)?(\d+(?:[.,]\d+)?)\s*(m\b|pies)/i.exec(text);
  const r = near ? Math.max(5, parseFeet(`${near[1]} ${near[2]}`)) : 5;
  return { reach: r, max: r };
}

export interface AttackOption {
  id: string;
  name: string;
  toHit: number;
  damage: string;
  damageType: string;
  reach: number;
  max: number;
  text: string;
  bonus?: boolean; // se usa como acción adicional
  legend?: number; // acciones legendarias que cuesta
}

/** Tipo de daño por el nombre del arma, para los ataques que no lo dicen. */
const weaponType = (name: string) => {
  const n = norm(name);
  if (/clava|garrote|maza|martillo|punetazo|puno|golpe|pisoton|embestida|cola|bast|roca|coz|casco|constri|aplast/.test(n)) return 'contundente';
  if (/mordisco|lanza|flecha|arco|ballesta|daga|pica|tridente|aguij|cuerno|jabalina|estoque|picotazo|pico|colmillo/.test(n)) return 'perforante';
  return /espada|hacha|cimitarra|garra|sable|alfanje|guja|alabarda|guadana|hoja|zarpa/.test(n) ? 'cortante' : '';
};
const damageTypeOf = (text: string) => /(contundente|cortante|perforante|fuego|frío|relámpago|trueno|ácido|veneno|necrótico|radiante|psíquico|fuerza)/i.exec(text)?.[1].toLowerCase() ?? '';

/** Ataques que puede hacer una ficha: los de su hoja (más el golpe desarmado) o los del monstruo. */
export function attacksOf(c: Pick<Campaign, 'characters' | 'monsters'>, t: Token): AttackOption[] {
  const ch = characterOf(c, t);
  if (ch) {
    const out: AttackOption[] = ch.attacks.map((a) => ({ id: a.id, name: a.name, toHit: a.toHit, damage: a.damage, damageType: a.damageType, text: '', ...attackRange(a) }));
    if (!ch.attacks.some((a) => /desarmad|puñ/i.test(a.name))) {
      const monk = levelIn(ch, 'monje');
      const str = abilityMod(ch.abilities.str);
      const mod = monk ? Math.max(str, abilityMod(ch.abilities.dex)) : str;
      const die = monk >= 17 ? '1d10' : monk >= 11 ? '1d8' : monk >= 5 ? '1d6' : '1d4';
      const damage = monk ? die + (mod < 0 ? mod : `+${mod}`) : String(Math.max(0, 1 + mod));
      out.push({ id: 'desarmado', name: 'Golpe desarmado', toHit: mod + proficiencyBonus(ch.level), damage, damageType: 'contundente', reach: 5, max: 5, text: '' });
    }
    return out;
  }
  return (monsterOf(c, t)?.actions ?? [])
    .filter((a) => a.toHit !== undefined)
    .map((a) => ({ bonus: readAction(a).cost === 'adicional' || undefined, legend: readAction(a).legend || undefined, id: a.name, name: a.name, toHit: a.toHit!, damage: a.damage ?? '', damageType: damageTypeOf(a.text) || weaponType(a.name), text: a.text, ...attackRange({ text: a.text || 'cuerpo a cuerpo' }) }));
}

/** Ventaja y desventaja que salen de los estados, la distancia y el alcance. */
export function attackEdge(c: Table, a: Token, b: Token, reach: number): { adv: string[]; dis: string[]; autoCrit: boolean } {
  const adv: string[] = [];
  const dis: string[] = [];
  const d = distanceFeet(a, b, c.map.feetPerCell);
  const ranged = reach > 10;
  const has = (t: Token, n: string) => t.conditions.includes(n);
  if (!ranged && has(a, 'Temerario')) adv.push('ataque temerario');
  if (has(b, 'Temerario')) adv.push(`${b.name} atacó temerario`);
  for (const n of ['Cegado', 'Envenenado', 'Asustado', 'Apresado', 'Derribado']) if (has(a, n)) dis.push(`${a.name} ${n.toLowerCase()}`);
  for (const n of ['Invisible', 'Escondido', 'Ayudado', 'Previsión']) if (has(a, n)) adv.push(`${a.name} ${n.toLowerCase()}`);
  for (const n of ['Cegado', 'Aturdido', 'Paralizado', 'Inconsciente', 'Petrificado', 'Apresado', 'Iluminado']) if (has(b, n)) adv.push(`${b.name} ${n.toLowerCase()}`);
  for (const n of ['Invisible', 'Esquivando', 'Borroso', 'Previsión']) if (has(b, n)) dis.push(`${b.name} ${n.toLowerCase()}`);
  if (has(b, 'Resguardado') && /aberraci|celestial|elemental|fe[eé]ric|\bhada|infernal|demonio|diablo|no.?muert|muerto/i.test(monsterOf(c, a)?.type ?? '')) dis.push(`${b.name} resguardado`);
  if (has(b, 'Derribado')) (d <= 5 ? adv : dis).push(`${b.name} derribado`);
  if (ranged && d > reach) dis.push('alcance largo');
  if (ranged && c.tokens.some((t) => t.id !== a.id && t.onMap && !t.prop && t.kind !== 'object' && t.hp > 0 && sideOf(t) !== sideOf(a) && !firstOf(t, INCAPACITATED) && distanceFeet(a, t, c.map.feetPerCell) <= 5)) dis.push('enemigo pegado');
  return { adv, dis, autoCrit: d <= 5 && (has(b, 'Paralizado') || has(b, 'Inconsciente')) };
}

export const canReact = (c: Pick<Campaign, 'combat'>, t: Token) => t.hp > 0 && !firstOf(t, INCAPACITATED) && whyNot(c, t, 'reaccion') === null;

/** Clase de armadura con lo que suman o quitan los conjuros y estados. */
export function acOf(c: Pick<Campaign, 'characters'>, t: Token): number {
  const has = (n: string) => t.conditions.includes(n);
  const ch = characterOf(c, t);
  const own = has('Armadura de mago') && ch ? Math.max(t.ac, 13 + abilityMod(ch.abilities.dex)) : t.ac;
  const base = has('Piel robliza') ? Math.max(16, own) : own;
  return base + (has('Escudo') ? 5 : 0) + (has('Protegido') ? 2 : 0) + (has('Acelerado') ? 2 : 0) - (has('Ralentizado') ? 2 : 0);
}

/** Acciones básicas que tiene cualquier criatura. */
export const BASIC_ACTIONS: { id: string; name: string; text: string }[] = [
  { id: 'esprintar', name: 'Esprintar', text: 'Sumas tu velocidad al movimiento de este turno.' },
  { id: 'retirada', name: 'Retirarse', text: 'Tu movimiento no provoca ataques de oportunidad este turno.' },
  { id: 'esquivar', name: 'Esquivar', text: 'Hasta tu próximo turno te atacan con desventaja y tienes ventaja en salvaciones de Destreza.' },
  { id: 'ayudar', name: 'Ayudar', text: 'Das ventaja a la próxima prueba o ataque de un aliado.' },
  { id: 'esconderse', name: 'Esconderse', text: 'Tiras Sigilo; si nadie te ve, tu próximo ataque tiene ventaja.' },
  { id: 'agarrar', name: 'Agarrar', text: 'Atletismo contra Atletismo o Acrobacias de una criatura a 5 pies.' },
  { id: 'empujar', name: 'Empujar', text: 'Atletismo contra Atletismo o Acrobacias: la derribas o la alejas 5 pies.' },
  { id: 'preparar', name: 'Preparar', text: 'Dejas listo un ataque: hasta tu próximo turno puedes hacerlo con tu reacción.' },
  { id: 'zafarse', name: 'Zafarse', text: 'Fuerza o Destreza para soltarte si estás agarrado o apresado.' },
  { id: 'buscar', name: 'Buscar', text: 'Tiras Percepción: encuentras trampas y puertas secretas a 30 pies.' },
  { id: 'usar', name: 'Usar objeto', text: 'Bebes una poción, abres un mecanismo, usas un objeto.' },
];

/** Hasta dónde puede arrastrarse una ficha ahora: pies, y casillas a la redonda. null = sin límite. */
export function dragLimit(c: Pick<Campaign, 'characters' | 'monsters' | 'combat' | 'map'>, t: Token): { feet: number; cells: number } | null {
  if (!limited(c, t) || !t.onMap) return null;
  const feet = c.combat.turnTokenId === t.id ? movementLeft(c, t) : 0;
  return { feet, cells: Math.floor(feet / (c.map.feetPerCell * moveFactor(t))) };
}

/** Pies que cuesta llevar la ficha de una casilla a otra. */
export const moveCost = (c: Pick<Campaign, 'map' | 'effects'> & { tokens?: Token[] }, t: Token, dx: number, dy: number) => pathCost(c, t, t.x + dx, t.y + dy);
