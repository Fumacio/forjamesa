// Piezas comunes de ataques, conjuros y zonas: salvaciones, daño con resistencias, estados y reacciones.
import type { Ability, Campaign, Character, ChatMessage, ReactionOption, RollResult, SpellFx, Token } from '../shared/types.ts';
import { formatMod, type Rng } from '../shared/dice.ts';
import { ABILITY_LABEL, abilityMod, proficiencyBonus } from '../shared/rules.ts';
import { featuresOf, resourcesOf } from '../shared/features.ts';
import { casterOf, lowestSlot } from '../shared/casters.ts';
import { levelIn, norm } from '../shared/classes.ts';
import { SPELL_BY_ID } from '../shared/spells.ts';
import { characterOf, distanceFeet, freshTurn, limited, monsterOf, sideOf, whyNot, type Cost } from '../shared/turns.ts';
import { inSight } from '../shared/vision.ts';
import { pop } from './pops.ts';

export interface Ask {
  t: Token;
  key: string;
  title: string;
  text: string;
  options: ReactionOption[];
  free?: boolean; // no gasta la reacción
}

export interface TurnDeps {
  rng: Rng;
  gm: boolean;
  canControl: (t: Token) => boolean;
  canSee: (t: Token) => boolean;
  walls?: boolean; // las paredes le cortan el paso
  roll: (expression: string, label: string, whisper: boolean, applied?: boolean) => RollResult;
  say: (msg: Pick<ChatMessage, 'text' | 'fx'>, whisper: boolean) => void;
  damage: (t: Token, amount: number) => void;
  fail: (msg: string) => never;
  /** Pregunta a quien controla la ficha si usa su reacción. La acción queda en pausa hasta que conteste. */
  ask: (q: Ask) => string | null;
  /** Las mismas herramientas, pero en nombre de quien controla esa ficha. */
  as: (t: Token) => TurnDeps;
  spawn: (monster: string, n: number, at: { x: number; y: number }, by: Token, calm: boolean) => Token[];
}

export const center = (t: Pick<Token, 'x' | 'y' | 'size'>) => ({ x: t.x + t.size / 2, y: t.y + t.size / 2, size: t.size });
export const notes = (...parts: (string | false | null | undefined | 0)[]) => parts.filter(Boolean).join(', ');
const feet = (c: Campaign, a: Token, b: Token) => distanceFeet(a, b, c.map.feetPerCell);

export function addCondition(t: Token, name: string, rounds?: number) {
  if (!t.conditions.includes(name)) {
    t.conditions.push(name);
    pop(t, 'estado', name);
  }
  if (rounds) t.condRounds = { ...(t.condRounds ?? {}), [name]: rounds };
}
export function dropCondition(t: Token, ...names: string[]) {
  t.conditions = t.conditions.filter((x) => !names.includes(x));
  if (t.condRounds) for (const n of names) delete t.condRounds[n];
}

/** Estado del turno listo para modificar. Cualquier cosa que no sea moverse impide deshacer el movimiento. */
export function touch(t: Token) {
  t.turn = { ...freshTurn(), ...t.turn };
  delete t.turn.undo;
  return t.turn;
}

/** Gasta la acción, la adicional o la reacción; falla si ya se usó o no toca. */
export function spend(c: Campaign, t: Token, cost: Cost, fail: (msg: string) => never) {
  const why = whyNot(c, t, cost);
  if (why) fail(why);
  if (!limited(c, t)) return;
  const turn = touch(t);
  if (cost === 'accion') {
    if (turn.action) turn.extraActions -= 1;
    else turn.action = true;
  } else if (cost === 'adicional') turn.bonus = true;
  else if (cost === 'reaccion') turn.reaction = true;
}

// ---------- Rasgos y conjuros que se usan como reacción ----------

export const hasFeature = (c: Campaign, t: Token, id: string) => {
  const ch = characterOf(c, t);
  return !!ch && featuresOf(ch).some((f) => f.id === id);
};
export const resourceLeft = (ch: Character, id: string) => resourcesOf(ch).find((r) => r.id === id)?.left ?? 0;
export function useResource(ch: Character, id: string) {
  const r = resourcesOf(ch).find((x) => x.id === id);
  if (r) ch.resUsed = { ...(ch.resUsed ?? {}), [id]: r.used + 1 };
}

const others = (c: Campaign, t: Token) => c.tokens.filter((o) => o.id !== t.id && o.onMap && !o.prop && o.kind !== 'object');
export const ready = (c: Campaign, t: Token) => limited(c, t) && t.onMap && whyNot(c, t, 'reaccion') === null;
export const sees = (c: Campaign, a: Token, b: Token) => !a.conditions.includes('Cegado') && !(b.hidden && sideOf(a) !== sideOf(b)) && inSight(c.map, a, b);

/** Espacio con el que puede lanzar ahora ese conjuro de reacción. null = no puede. */
export function reactionSlot(c: Campaign, t: Token, id: string, min = 1): number | null {
  const ch = casterOf(c, t);
  const own = ch?.spells?.find((s) => s.id === id);
  if (!ch || !own || (own.prepared === false && !own.always)) return null;
  return lowestSlot(ch, id, Math.max(min, SPELL_BY_ID.get(id)!.level));
}

/** Gasta el espacio (o el uso innato) de quien lanza. */
export function useSlot(ch: Character, t: Token | undefined, id: string, slot: number) {
  if (!ch.fixed) {
    if (slot > 0) ch.slotsUsed = Array.from({ length: 9 }, (_, i) => (ch.slotsUsed?.[i] ?? 0) + (i === slot - 1 ? 1 : 0));
  } else if (t) {
    const key = ch.daily?.[id] === undefined ? (slot > 0 ? `n${slot}` : '') : ch.daily[id] < 0 ? '' : `c:${id}`;
    if (key) t.spent = { ...t.spent, [key]: (t.spent?.[key] ?? 0) + 1 };
  }
}

/** Lanza un conjuro de reacción sin objetivos propios (Escudo, Absorber elementos). */
export function reactWith(c: Campaign, t: Token, id: string, d: TurnDeps) {
  const slot = reactionSlot(c, t, id) ?? 0;
  const spell = SPELL_BY_ID.get(id)!;
  spend(c, t, 'reaccion', d.fail);
  useSlot(casterOf(c, t)!, t, id, slot);
  const fx: SpellFx = { name: spell.name, by: t.name, kind: 'aura', color: spell.color, from: null, to: [center(t)], radius: 0 };
  d.say({ text: `🛡 ${t.name} reacciona con ${spell.name}${slot ? ` (nv. ${slot})` : ''}.`, fx }, t.hidden);
}

const ELEMENTS = ['ácido', 'frío', 'fuego', 'relámpago', 'trueno', 'elemental'];
const PHYSICAL = ['contundente', 'cortante', 'perforante'];

export interface Hit {
  total: number;
  ac: number;
  natural: boolean; // 20 natural: la CA no lo evita
  melee: boolean;
  weapon: boolean;
  type: string;
  name: string;
}
export interface Defense {
  ac: number;
  half: boolean;
  less: number;
}

/** Ventana de defensa: lo que puede hacer el objetivo cuando un ataque está a punto de darle. */
export function defend(c: Campaign, b: Token, a: Token, h: Hit, d: TurnDeps): Defense {
  const out: Defense = { ac: 0, half: false, less: 0 };
  if (!ready(c, b)) return out;
  const ch = characterOf(c, b);
  const options: ReactionOption[] = [];
  const helps = (n: number) => !h.natural && h.total < h.ac + n;
  const slot = reactionSlot(c, b, 'escudo');
  if (slot !== null && helps(5)) options.push({ id: 'escudo', name: 'Escudo', text: `+5 a la CA: el ataque falla. ${slot ? `Gasta un espacio de nivel ${slot}` : 'Innato'}` });
  if (h.melee && sees(c, b, a)) {
    const m = monsterOf(c, b);
    const parry = Number(/parada \(reacci[oó]n\)[^+]{0,20}\+(\d)/i.exec(m?.traits ?? '')?.[1] ?? /suma (\d)/i.exec(m?.actions.find((x) => /^parada/i.test(x.name))?.text ?? '')?.[1] ?? 0);
    if (parry && helps(parry)) options.push({ id: 'parada', name: 'Parada', text: `+${parry} a la CA contra este golpe` });
    const prof = ch ? proficiencyBonus(ch.level) : 0;
    if (hasFeature(c, b, 'duelista defensivo') && helps(prof)) options.push({ id: 'duelista', name: 'Duelista defensivo', text: `+${prof} a la CA contra este golpe` });
    if (options.some((o) => o.id === 'parada')) out.ac = parry;
    else if (options.some((o) => o.id === 'duelista')) out.ac = prof;
  }
  if (hasFeature(c, b, 'esquiva asombrosa') && sees(c, b, a)) options.push({ id: 'esquiva', name: 'Esquiva asombrosa', text: 'Recibes la mitad del daño' });
  if (h.weapon && !h.melee && hasFeature(c, b, 'desviar proyectiles')) options.push({ id: 'proyectil', name: 'Desviar proyectiles', text: `Reduces el daño en 1d10${formatMod(abilityMod(ch!.abilities.dex) + levelIn(ch!, 'monje'))}` });
  if (hasFeature(c, b, 'resistencia de la piedra') && resourceLeft(ch!, 'piedra')) options.push({ id: 'piedra', name: 'Resistencia de la piedra', text: `Reduces el daño en 1d12${formatMod(abilityMod(ch!.abilities.con))}` });
  if (ELEMENTS.includes(h.type) && reactionSlot(c, b, 'absorber-elementos') !== null) options.push({ id: 'absorber', name: 'Absorber elementos', text: `Mitad de daño de ${h.type}, y tu próximo golpe suma 1d6` });
  const bonus = out.ac;
  out.ac = 0;
  if (!options.length) return out;
  const who = a.hidden && !d.canSee(a) ? 'Algo' : a.name;
  const pick = d.ask({ t: b, key: 'defensa', title: `¡${who} te va a dar!`, text: `${h.name}: ${h.total} contra tu CA ${h.ac}${h.natural ? ' (crítico)' : ''}.`, options });
  if (!pick) return out;
  if (pick === 'escudo') {
    reactWith(c, b, 'escudo', d);
    addCondition(b, 'Escudo', 1);
    out.ac = 5;
    return out;
  }
  if (pick === 'absorber') {
    absorb(c, b, d);
    out.half = true;
    return out;
  }
  spend(c, b, 'reaccion', d.fail);
  const said = options.find((o) => o.id === pick)!;
  d.say({ text: `🛡 ${b.name} reacciona: ${said.name}.` }, b.hidden);
  if (pick === 'parada' || pick === 'duelista') out.ac = bonus;
  else if (pick === 'esquiva') out.half = true;
  else {
    const dice = pick === 'proyectil' ? `1d10${formatMod(abilityMod(ch!.abilities.dex) + levelIn(ch!, 'monje'))}` : `1d12${formatMod(abilityMod(ch!.abilities.con))}`;
    if (pick === 'piedra') useResource(ch!, 'piedra');
    out.less = Math.max(0, d.as(b).roll(dice, `${b.name}: ${said.name}`, b.hidden).total);
  }
  return out;
}

function absorb(c: Campaign, t: Token, d: TurnDeps) {
  reactWith(c, t, 'absorber-elementos', d);
  addCondition(t, 'Carga elemental', 2);
}

/** Bardo rival a 60 pies: resta su dado a un ataque que está por dar. */
export function cuttingWords(c: Campaign, a: Token, total: number, ac: number, d: TurnDeps): number {
  for (const o of others(c, a)) {
    if (sideOf(o) === sideOf(a) || !ready(c, o) || !hasFeature(c, o, 'palabras cortantes') || feet(c, o, a) > 60 || !sees(c, o, a)) continue;
    const ch = characterOf(c, o)!;
    const die = ch.level >= 15 ? 12 : ch.level >= 10 ? 10 : ch.level >= 5 ? 8 : 6;
    if (!resourceLeft(ch, 'inspiracion') || total - die >= ac) continue;
    if (!d.ask({ t: o, key: 'palabras', title: 'Palabras cortantes', text: `${a.name} va a impactar: ${total} contra CA ${ac}.`, options: [{ id: 'si', name: 'Palabras cortantes', text: `Le restas 1d${die}. Gasta un dado de inspiración` }] })) continue;
    spend(c, o, 'reaccion', d.fail);
    useResource(ch, 'inspiracion');
    const n = d.as(o).roll(`1d${die}`, `${o.name}: Palabras cortantes`, o.hidden).total;
    d.say({ text: `🎵 ${o.name} distrae a ${a.name}: −${n} al ataque.` }, o.hidden);
    return n;
  }
  return 0;
}

// ---------- Salvaciones ----------

/** Paladín aliado a 10 pies: suma su Carisma. */
function auraBonus(c: Campaign, t: Token): number {
  let best = 0;
  for (const o of c.tokens) {
    if (o.kind !== 'pc' || o.hp <= 0 || o.conditions.includes('Inconsciente') || sideOf(o) !== sideOf(t)) continue;
    if (o !== t && (!o.onMap || !t.onMap || feet(c, o, t) > 10)) continue;
    if (hasFeature(c, o, 'aura de proteccion')) best = Math.max(best, 1, abilityMod(characterOf(c, o)!.abilities.cha));
  }
  return best;
}

/** Rasgos que dan ventaja en una salvación. */
function featureEdge(ch: Character, ability: Ability, magic: boolean, against: string, t: Token): boolean {
  const ids = new Set(featuresOf(ch).map((f) => f.id));
  const awake = !['Cegado', 'Ensordecido', 'Incapacitado', 'Inconsciente'].some((x) => t.conditions.includes(x));
  return (
    (ability === 'dex' && awake && ids.has('sentir el peligro')) ||
    (magic && (ids.has('resistencia magica') || (['int', 'wis', 'cha'].includes(ability) && ids.has('astucia gnoma')))) ||
    (against === 'Hechizado' && ids.has('ancestro feerico')) || (against === 'Asustado' && ids.has('valiente')) ||
    (against === 'Envenenado' && (ids.has('resistencia enana') || ids.has('resistencia construida'))) ||
    (ability === 'con' && against === 'Concentración' && ids.has('conjurador de guerra'))
  );
}

export interface SaveResult {
  ok: boolean;
  text: string;
}

/** Salvación de una ficha: bonificador, estados que la afectan y lo que se puede hacer si falla. */
export function rollSave(c: Campaign, t: Token, ability: Ability, dc: number, rng: Rng, o: { magic?: boolean; d?: TurnDeps; why?: string; against?: string } = {}): SaveResult {
  const ch = characterOf(c, t);
  const mon = monsterOf(c, t);
  const has = (...names: string[]) => names.some((n) => t.conditions.includes(n));
  let mod = 0;
  if (ch) mod = abilityMod(ch.abilities[ability]) + (ch.saveProficiencies.includes(ability) ? proficiencyBonus(ch.level) : 0);
  else if (mon) mod = mon.saves?.[ability] ?? abilityMod(mon.abilities[ability]);
  if (ch && !ch.saveProficiencies.includes(ability) && hasFeature(c, t, 'alma de diamante')) mod += proficiencyBonus(ch.level);
  mod += auraBonus(c, t);
  if (has('Ralentizado') && ability === 'dex') mod -= 2;
  let total = NaN;
  if (!((ability === 'str' || ability === 'dex') && has('Aturdido', 'Paralizado', 'Inconsciente', 'Petrificado'))) {
    const up = (ability === 'dex' && has('Esquivando', 'Acelerado')) || (o.magic && /resistencia m[aá]gica/i.test(mon?.traits ?? '')) || (ability === 'str' && has('Furia')) ||
      has('Previsión') || (ability === 'wis' && has('Esperanzado')) || (!!ch && featureEdge(ch, ability, !!o.magic, o.against ?? '', t));
    const down = ability === 'dex' && has('Apresado');
    // «Afortunado» de los medianos: los 1 naturales se repiten
    const lucky = !!ch && featuresOf(ch).some((f) => f.id === 'afortunado (mediano)');
    const d20 = () => {
      const n = rng(20);
      return n === 1 && lucky ? rng(20) : n;
    };
    const a = d20();
    const b = up !== down ? d20() : a;
    total = (up ? Math.max(a, b) : Math.min(a, b)) + mod;
    if (has('Bendecido')) total += rng(4);
    if (has('Perdición')) total -= rng(4);
  }
  const done = (ok: boolean, extra = '') => ({ ok, text: Number.isNaN(total) ? `falla automáticamente${extra}` : `${total} ${ok ? '✓' : '✗'}${extra}` });
  if (total >= dc || !o.d) return done(total >= dc);
  const d = o.d;
  const label = `${o.why ?? 'Salvación'}: ${ABILITY_LABEL[ability]} ${Number.isNaN(total) ? 'fallida' : `${total} contra CD ${dc}`}.`;
  // Resistencia legendaria: no gasta la reacción
  const legend = Number(/resistencia legendaria \((\d)/i.exec(mon?.traits ?? '')?.[1] ?? 0) - (t.spent?.legendaria ?? 0);
  if (legend > 0 && c.combat.active) {
    if (d.ask({ t, key: 'legendaria', title: `${t.name} falla la salvación`, text: label, free: true, options: [{ id: 'si', name: 'Resistencia legendaria', text: `Convierte el fallo en éxito (quedan ${legend})` }] })) {
      t.spent = { ...t.spent, legendaria: (t.spent?.legendaria ?? 0) + 1 };
      return done(true, ' (resistencia legendaria)');
    }
  }
  // Indómito y Alma de diamante: repetir la salvación
  for (const [id, res, name] of [['indomito', 'indomito', 'Indómito'], ['alma de diamante', 'ki', 'Alma de diamante']] as const) {
    if (!ch || Number.isNaN(total) || !limited(c, t) || !hasFeature(c, t, id) || !resourceLeft(ch, res) || 20 + mod < dc) continue;
    if (!d.ask({ t, key: res, title: 'Fallaste la salvación', text: label, free: true, options: [{ id: 'si', name, text: `Tiras otra vez (quedan ${resourceLeft(ch, res)})` }] })) continue;
    useResource(ch, res);
    const again = rng(20) + mod + (has('Bendecido') ? rng(4) : 0) - (has('Perdición') ? rng(4) : 0);
    total = again;
    if (again >= dc) return done(true, ` (${name.toLowerCase()})`);
    break;
  }
  if (!Number.isNaN(total))
    for (const ally of [t, ...others(c, t)]) {
      if (sideOf(ally) !== sideOf(t) || !ready(c, ally) || !hasFeature(c, ally, 'destello de genio') || (ally !== t && (feet(c, ally, t) > 30 || !sees(c, ally, t)))) continue;
      const maker = characterOf(c, ally)!;
      const plus = Math.max(1, abilityMod(maker.abilities.int));
      if (total + plus < dc || !resourceLeft(maker, 'genio')) continue;
      if (!d.ask({ t: ally, key: 'genio', title: `${t.name} falla la salvación`, text: label, options: [{ id: 'si', name: 'Destello de genio', text: `Suma ${plus} y la supera` }] })) continue;
      spend(c, ally, 'reaccion', d.fail);
      useResource(maker, 'genio');
      total += plus;
      return done(true, ` (destello de genio de ${ally.name})`);
    }
  return done(false);
}

/** Despejamentes: convierte en éxito una salvación de concentración fallida. */
export function mindSharpener(c: Campaign, t: Token, text: string, d: TurnDeps): boolean {
  const ch = characterOf(c, t);
  if (!ch || !ready(c, t) || !hasFeature(c, t, 'despejamentes') || !resourceLeft(ch, 'despejamentes')) return false;
  if (!d.ask({ t, key: 'despejamentes', title: 'Vas a perder la concentración', text, options: [{ id: 'si', name: 'Despejamentes', text: 'Mantienes la concentración. Gasta una carga' }] })) return false;
  spend(c, t, 'reaccion', d.fail);
  useResource(ch, 'despejamentes');
  return true;
}

// ---------- Daño ----------

const RACE_RESIST: [RegExp, string][] = [[/tiefling|tiflin/, 'fuego'], [/enano/, 'veneno'], [/aasimar/, 'radiante'], [/goliath|goliat/, 'frío']];

/** Resistencia, vulnerabilidad o inmunidad a un tipo de daño. */
export function resist(c: Campaign, t: Token, type: string, magic: boolean): { k: number; why: string } {
  if (!type) return { k: 1, why: '' };
  if (t.conditions.includes('Petrificado') || ((t.conditions.includes('Furia') || t.conditions.includes('Piel pétrea')) && PHYSICAL.includes(type))) return { k: 0.5, why: 'resiste' };
  const ch = characterOf(c, t);
  if (ch) return RACE_RESIST.some(([re, x]) => x === type && re.test(norm(ch.race))) ? { k: 0.5, why: 'resiste' } : { k: 1, why: '' };
  const traits = monsterOf(c, t)?.traits ?? '';
  const said = (re: RegExp) => {
    for (const m of traits.matchAll(re))
      for (const part of m[1].split(';')) if (part.toLowerCase().includes(type) && !(/no m[aá]gic/i.test(part) && (magic || PHYSICAL.includes(type)))) return true;
    return false;
  };
  if (said(/(?:inmunidad a daño:|inmune a(?:l)?) ([^.\n]*)/gi)) return { k: 0, why: 'inmune' };
  if (said(/(?:resistencia a daño:|resistente a(?:l)?) ([^.\n]*)/gi)) return { k: 0.5, why: 'resiste' };
  if (said(/(?:vulnerabilidad a daño:|vulnerable a(?:l)?) ([^.\n]*)/gi)) return { k: 2, why: 'vulnerable' };
  return { k: 1, why: '' };
}

/** ¿Es inmune a ese estado? */
export const immuneTo = (c: Campaign, t: Token, condition: string) => {
  const on = (x: string) => t.conditions.includes(x);
  if (condition === 'Asustado' && on('Heroico')) return true;
  if (['Asustado', 'Hechizado'].includes(condition) && (on('Resguardado') || (on('Furia') && hasFeature(c, t, 'furia irreflexiva')))) return true;
  if (['Apresado', 'Paralizado', 'Frenado', 'Ralentizado'].includes(condition) && on('Libre')) return true;
  if (condition === 'Envenenado' && hasFeature(c, t, 'pureza de cuerpo')) return true;
  // Auras de paladín: valen para él y sus aliados a 10 pies
  const aura = { Asustado: 'aura de coraje', Hechizado: 'aura de devocion' }[condition];
  if (aura && c.tokens.some((o) => o.kind === 'pc' && o.hp > 0 && !o.conditions.includes('Inconsciente') && sideOf(o) === sideOf(t) && (o === t || (o.onMap && t.onMap && feet(c, o, t) <= 10)) && hasFeature(c, o, aura))) return true;
  const list = /inmunidad a estados: ([^.\n]*)/i.exec(monsterOf(c, t)?.traits ?? '')?.[1];
  return !!list && norm(list).includes(norm(condition));
};

/** Aplica daño con resistencias. Devuelve lo que entró y la nota para el mensaje. */
export function harm(c: Campaign, t: Token, amount: number, type: string, d: TurnDeps, o: { magic?: boolean; asked?: boolean; by?: Token; name?: string } = {}): { n: number; note: string } {
  const r = resist(c, t, type, !!o.magic);
  let n = Math.floor(Math.max(0, amount) * r.k);
  let note = r.why;
  if (n && !o.asked && r.k >= 1 && ELEMENTS.includes(type) && ready(c, t) && reactionSlot(c, t, 'absorber-elementos') !== null) {
    if (d.ask({ t, key: 'absorber', title: `Vas a recibir daño de ${type}`, text: `${o.name ?? 'El golpe'} te hace ${n} de ${type}.`, options: [{ id: 'si', name: 'Absorber elementos', text: 'Recibes la mitad, y tu próximo golpe suma 1d6' }] })) {
      absorb(c, t, d);
      n = Math.floor(n / 2);
      note = 'absorbe la mitad';
    }
  }
  if (n && d.canControl(t)) d.damage(t, n);
  return { n, note };
}

export interface SaveCase {
  ability: Ability;
  dc: number;
  dmg: number;
  type: string;
  onSave?: 'mitad' | 'nada' | 'igual';
  name: string;
  by?: Token;
  magic?: boolean;
  against?: string; // estado que pondría
}
/** Salvación contra daño, con Evasión. */
export function saveOrHarm(c: Campaign, t: Token, s: SaveCase, d: TurnDeps): { failed: boolean; n: number; text: string } {
  const r = rollSave(c, t, s.ability, s.dc, d.rng, { magic: s.magic, d, why: s.name, against: s.against });
  const evades = s.ability === 'dex' && s.onSave === 'mitad' && hasFeature(c, t, 'evasion') && !t.conditions.includes('Inconsciente');
  const base = r.ok ? (s.onSave === 'igual' ? s.dmg : s.onSave === 'mitad' && !evades ? Math.floor(s.dmg / 2) : 0) : evades ? Math.floor(s.dmg / 2) : s.dmg;
  const h = base ? harm(c, t, base, s.type, d, { magic: s.magic, by: s.by, name: s.name }) : { n: 0, note: '' };
  if (r.ok && !h.n) pop(t, 'falla', 'Resiste', t.hidden);
  return { failed: !r.ok, n: h.n, text: notes(`salvación ${r.text}`, evades && 'evasión', (h.n > 0 || !!h.note) && `${h.n} de ${s.type || 'daño'}${h.note ? ` (${h.note})` : ''}`) };
}
