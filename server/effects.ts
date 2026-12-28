// Conjuros que duran: zonas y auras, estados que mantiene una concentración e invocaciones.
import { nanoid } from 'nanoid';
import type { Action, ActiveEffect, Campaign, SpellFx, Token } from '../shared/types.ts';
import type { Spell, ZoneMoment } from '../shared/spells.ts';
import { spellMod } from '../shared/spells.ts';
import { areaCells, areaOf, tokensIn } from '../shared/areas.ts';
import { casterOf } from '../shared/casters.ts';
import { readAction } from '../shared/monsterActions.ts';
import { affectedBy, inZone, ruleOf } from '../shared/zones.ts';
import { characterOf, distanceFeet, INCAPACITATED, limited, monsterOf, speedOf } from '../shared/turns.ts';
import { inSight } from '../shared/vision.ts';
import { abilityMod } from '../shared/rules.ts';
import { addCondition, center, dropCondition, harm, hasFeature, notes, rollSave, saveOrHarm, spend, touch, type TurnDeps } from './combat.ts';
import { resolveSpell } from './spells.ts';

type Say = (text: string) => void;

export const newEffect = (spell: Spell, by: Token, o: { level: number; atk: number; dc: number; dice: string; own?: boolean }): ActiveEffect => ({
  id: nanoid(8), spell: spell.id, name: spell.name, color: spell.color, by: by.name, caster: by.id, level: o.level,
  conc: spell.concentration || undefined, rounds: spell.rounds, atk: o.atk, dc: o.dc, dice: o.dice, rule: o.own ? spell : undefined,
});

/** Quita el efecto con todo lo que mantenía: estados, invocados y la concentración. */
export function endEffect(c: Campaign, e: ActiveEffect, say?: Say) {
  if (!c.effects?.includes(e)) return;
  c.effects = c.effects.filter((x) => x !== e);
  for (const [id, cond] of e.marks ?? []) {
    const t = c.tokens.find((x) => x.id === id);
    if (t && !c.effects.some((x) => x.marks?.some(([i, n]) => i === id && n === cond))) dropCondition(t, cond);
  }
  if (e.summons?.length) for (const t of c.tokens) if (e.summons.includes(t.id)) t.hp = 0;
  const caster = c.tokens.find((t) => t.id === e.caster);
  if (e.conc && caster && !c.effects.some((x) => x.conc && x.caster === e.caster)) dropCondition(caster, 'Concentración');
  say?.(`⌛ Termina ${e.name} de ${e.by}.`);
}

/** Pone al día los efectos después de cada acción: concentración perdida, estados quitados, auras que se mueven. Devuelve las fichas a retirar. */
export function settle(c: Campaign, say: Say): string[] {
  const gone: string[] = [];
  for (const e of [...(c.effects ?? [])]) {
    const caster = c.tokens.find((t) => t.id === e.caster);
    const quiet = caster?.hidden ? undefined : say;
    if (caster && e.conc && caster.conditions.some((x) => INCAPACITATED.includes(x))) dropCondition(caster, 'Concentración');
    if (e.spell === 'armadura-de-agathys' && caster && caster.tempHp <= 0) endEffect(c, e, quiet);
    if (!caster || (e.conc && (!caster.conditions.includes('Concentración') || (caster.maxHp > 0 && caster.hp <= 0)))) {
      endEffect(c, e, quiet);
      if (caster) dropCondition(caster, 'Concentración');
      continue;
    }
    if (!c.effects!.includes(e)) continue;
    const had = !!e.marks;
    if (e.marks) e.marks = e.marks.filter(([id, cond]) => c.tokens.find((t) => t.id === id)?.conditions.includes(cond));
    if (e.summons) e.summons = e.summons.filter((id) => (c.tokens.find((t) => t.id === id)?.hp ?? 0) > 0);
    const rule = ruleOf(e);
    if ((had && !e.marks!.length && !e.zone && !rule?.use && !e.summons) || (e.summons && !e.summons.length) || e.n === 0) {
      endEffect(c, e, quiet);
      continue;
    }
    if (e.zone?.follow) {
      const area = rule && areaOf(rule);
      if (area) Object.assign(e.zone, { at: { x: caster.x + caster.size / 2, y: caster.y + caster.size / 2 }, cells: areaCells(area, caster, center(caster), c.map) });
    }
  }
  if (!c.effects?.length) delete c.effects;
  // Lo invocado que cae a 0 PG desaparece
  for (const t of c.tokens) if (t.summon && t.hp <= 0) gone.push(t.id);
  return gone;
}

const affects = (moment: ZoneMoment, e: ActiveEffect) => !!ruleOf(e)?.zone?.on.includes(moment);

/** Aplica la zona a una ficha. */
export function trigger(c: Campaign, e: ActiveEffect, t: Token, moment: ZoneMoment, d0: TurnDeps) {
  const rule = ruleOf(e);
  if (!rule || !e.zone || t.hp <= 0) return;
  const caster = c.tokens.find((x) => x.id === e.caster);
  const d = caster ? d0.as(caster) : d0;
  if (moment !== 'paso') e.zone.hit.push(t.id);
  const whisper = t.hidden || !!caster?.hidden;
  const dmg = e.dice ? d.roll(e.dice, `${e.name} → ${t.name}`, whisper, true).total : 0;
  let failed = true;
  let text: string;
  if (rule.save) {
    const s = saveOrHarm(c, t, { ability: rule.save, dc: e.dc, dmg, type: rule.damageType ?? '', onSave: rule.onSave, name: e.name, by: caster, magic: true, against: rule.condition }, d);
    failed = s.failed;
    text = s.text;
  } else {
    const h = dmg ? harm(c, t, dmg, rule.damageType ?? '', d, { magic: true, by: caster, name: e.name }) : { n: 0, note: '' };
    text = h.n || h.note ? `${h.n} de ${rule.damageType}${h.note ? ` (${h.note})` : ''}` : '';
  }
  if (failed) mark(e, rule, t, d);
  if (failed && rule.zone?.stun && limited(c, t)) touch(t).action = true;
  const why = { lanzar: '', entrar: 'entra en ', inicio: 'empieza su turno en ', fin: 'termina su turno en ', paso: 'camina por ' }[moment];
  const fx: SpellFx = { name: e.name, by: e.by, kind: 'onda', type: rule.damageType, color: e.color, from: null, to: [center(t)], radius: t.size / 2, quiet: true };
  d.say({ text: `✨ ${t.name} ${why}${e.name}: ${notes(text, failed && rule.save && rule.condition?.toLowerCase(), failed && rule.save && rule.fail) || 'sin efecto'}`, fx }, whisper);
}

/** Pone el estado del conjuro y lo deja atado al efecto, para quitarlo cuando termine. */
export function mark(e: ActiveEffect | undefined, spell: Spell, t: Token, d: TurnDeps) {
  if (!spell.condition || (!d.canControl(t) && t.id !== e?.caster)) return;
  if (!e) return addCondition(t, spell.condition, spell.rounds);
  // Caer al suelo no depende de que el conjuro siga
  if (spell.condition === 'Derribado') return addCondition(t, spell.condition);
  addCondition(t, spell.condition);
  if (!e.marks?.some(([id, n]) => id === t.id && n === spell.condition)) e.marks = [...(e.marks ?? []), [t.id, spell.condition]];
}

/** Recorrido de una ficha: qué zonas cruza por primera vez y cuántas casillas dañinas pisa. Devuelve dónde se detuvo. */
export function crossZones(c: Campaign, t: Token, path: { x: number; y: number }[], d: TurnDeps): boolean {
  const thorns = new Map<ActiveEffect, number>();
  let hurt = false;
  let stop = path.length;
  for (let i = 0; i < path.length && i < stop; i++) {
    const before = { x: t.x, y: t.y, size: t.size };
    Object.assign(t, path[i]);
    for (const e of c.effects ?? []) {
      if ((e.zone?.follow && e.caster === t.id) || !inZone(e, t) || !affectedBy(c.tokens, e, t)) continue;
      if (affects('paso', e)) thorns.set(e, (thorns.get(e) ?? 0) + 1);
      if (!affects('entrar', e) || e.zone!.hit.includes(t.id) || inZone(e, before)) continue;
      trigger(c, e, t, 'entrar', d);
      hurt = true;
      // Apresado, derribado a 0 PG…: no sigue
      if (t.hp <= 0 || !speedOf(c, t)) stop = i;
    }
  }
  for (const [e, n] of thorns) {
    const m = /^(\d+)(d\d+)/.exec(e.dice);
    if (!m || t.hp <= 0) continue;
    trigger(c, { ...e, dice: `${Number(m[1]) * n}${m[2]}` }, t, 'paso', d);
    hurt = true;
  }
  return hurt;
}

export function endTurn(c: Campaign, t: Token, d: TurnDeps) {
  for (const e of [...(c.effects ?? [])]) {
    if (affects('fin', e) && inZone(e, t) && affectedBy(c.tokens, e, t) && !e.zone!.hit.includes(t.id)) trigger(c, e, t, 'fin', d);
    // «Repite la salvación al final de cada uno de sus turnos»
    const rule = ruleOf(e);
    const cond = e.marks?.find(([id]) => id === t.id)?.[1];
    if (!rule?.again || !rule.save || !cond || t.hp <= 0) continue;
    const s = rollSave(c, t, rule.save, e.dc, d.rng, { magic: true, d, why: e.name, against: cond });
    if (s.ok) {
      e.marks = e.marks!.filter(([id]) => id !== t.id);
      dropCondition(t, cond);
    }
    d.say({ text: `${t.name} repite la salvación contra ${e.name}: ${s.text}${s.ok ? `, ya no está ${cond.toLowerCase()}` : ''}.` }, t.hidden);
    if (!s.ok && rule.burns) {
      const by = c.tokens.find((x) => x.id === e.caster);
      const n = (by ? d.as(by) : d).roll(rule.burns, `${e.name} → ${t.name}`, t.hidden, true).total;
      const h = harm(c, t, n, rule.damageType ?? '', d, { magic: true, by, name: e.name });
      d.say({ text: `${e.name}: ${t.name} recibe ${h.n} de ${rule.damageType}${h.note ? ` (${h.note})` : ''}.` }, t.hidden);
    }
  }
}

export function startTurn(c: Campaign, t: Token, d: TurnDeps) {
  for (const e of c.effects ?? []) if (e.zone) e.zone.hit = [];
  for (const x of c.tokens) if (x.turn?.sneak || x.turn?.once) x.turn = { ...x.turn, sneak: false, once: undefined };
  for (const e of [...(c.effects ?? [])]) {
    if (e.caster === t.id && e.rounds !== undefined && (e.rounds -= 1) <= 0) endEffect(c, e, t.hidden ? undefined : (text) => d.say({ text }, false));
  }
  if (t.conditions.includes('Heroico')) {
    const by = c.tokens.find((x) => x.id === c.effects?.find((e) => e.spell === 'heroismo' && e.marks?.some(([id]) => id === t.id))?.caster);
    const n = Math.max(1, by && casterOf(c, by) ? spellMod(casterOf(c, by)!) : 1);
    if (d.canControl(t)) t.tempHp = Math.max(t.tempHp, n);
  }
  const ch = characterOf(c, t);
  if (ch && t.hp > 0 && t.hp <= t.maxHp / 2 && hasFeature(c, t, 'superviviente')) {
    const n = 5 + Math.max(0, abilityMod(ch.abilities.con));
    d.damage(t, -n);
    d.say({ text: `${t.name} recupera ${n} PG (superviviente).` }, t.hidden);
  }
  if (t.conditions.includes('Confundido')) {
    const n = d.rng(10);
    if (n <= 6 && limited(c, t)) touch(t).action = true;
    d.say({ text: `❓ ${t.name} está confundido (${n}): ${n === 1 ? 'camina en una dirección al azar y no actúa' : n <= 6 ? 'no hace nada este turno' : n <= 8 ? 'ataca a alguien al azar que tenga al lado' : 'actúa con normalidad'}.` }, t.hidden);
  }
  if (t.conditions.includes('Acelerado')) t.turn = { ...t.turn!, extraActions: 1, haste: true };
  // Acciones de monstruo que se recargan
  const m = monsterOf(c, t);
  for (const key of Object.keys(t.spent ?? {}).filter((k) => k.startsWith('r:'))) {
    const a = m?.actions.find((x) => `r:${x.name}` === key);
    const n = d.rng(6);
    const ok = !a || n >= (readAction(a).recharge ?? 6);
    if (ok) delete t.spent![key];
    d.as(t).say({ text: `🎲 ${t.name}: ${key.slice(2)} ${ok ? 'se recarga' : 'sigue sin recargarse'} (${n}).` }, true);
  }
  for (const e of [...(c.effects ?? [])]) if (affects('inicio', e) && inZone(e, t) && affectedBy(c.tokens, e, t)) trigger(c, e, t, 'inicio', d);
}

/** Vuelve a usar un conjuro activo: mover la zona, pasar la marca, repetir el ataque… */
export function useEffect(c: Campaign, e: ActiveEffect, t: Token, action: Extract<Action, { type: 'effect/use' }>, d: TurnDeps) {
  const rule = ruleOf(e);
  const use = rule?.use;
  if (!rule || !use) return d.fail(`${e.name} no se puede volver a usar`);
  const whisper = !!action.whisper || t.hidden;
  const strict = limited(c, t);
  const reach = (b: Pick<Token, 'x' | 'y' | 'size'>, from: Pick<Token, 'x' | 'y' | 'size'>, what: string) => {
    const dist = distanceFeet(from, b, c.map.feetPerCell);
    if (strict && dist > use.range) d.fail(`${what} está a ${dist} pies y ${e.name} llega a ${use.range}`);
  };
  const seen = (id: string) => c.tokens.find((x) => x.id === id && !x.prop && d.canSee(x));
  const at = action.at && Number.isFinite(action.at.x) && Number.isFinite(action.at.y) ? { x: Number(action.at.x), y: Number(action.at.y) } : null;

  if (use.kind === 'esprintar') {
    spend(c, t, use.cost, d.fail);
    if (strict) touch(t).extraMove += speedOf(c, t);
    return d.say({ text: `✨ ${t.name} esprinta con ${e.name}.` }, whisper);
  }
  if (use.kind === 'mover') {
    const area = areaOf(rule);
    if (!at || !area || !e.zone) return d.fail(`Elige a dónde mover ${e.name}`);
    const cell = (p: { x: number; y: number }) => ({ x: Math.floor(p.x), y: Math.floor(p.y), size: 1 });
    reach(cell(at), cell(e.zone.at), 'Ese punto');
    spend(c, t, use.cost, d.fail);
    Object.assign(e.zone, { at, cells: areaCells(area, null, at, c.map) });
    d.say({ text: `✨ ${t.name} mueve ${e.name}.` }, whisper);
    // La esfera flamígera embiste a quien pilla en su casilla
    if (e.spell === 'esfera-flamigera') for (const b of tokensIn([[Math.floor(at.x), Math.floor(at.y)]], c.tokens.filter((x) => x.onMap && !x.prop && x.hp > 0))) if (!e.zone.hit.includes(b.id)) trigger(c, e, b, 'entrar', d);
    return;
  }
  const last = e.marks?.[0]?.[0];
  if (use.kind === 'marcar') {
    const b = seen(String(action.targets?.[0]));
    if (!b || b === t) return d.fail('Elige un objetivo');
    const old = c.tokens.find((x) => x.id === last);
    if (strict && old && old.hp > 0) return d.fail(`${e.name} solo se pasa cuando ${old.name} cae`);
    reach(b, t, b.name);
    spend(c, t, use.cost, d.fail);
    if (old) dropCondition(old, rule.condition!);
    e.marks = [];
    mark(e, rule, b, d);
    return d.say({ text: `✨ ${t.name} pasa ${e.name} a ${b.name}.` }, whisper || b.hidden);
  }
  // Repetir el ataque o la salvación
  const area = areaOf(rule);
  const ids = use.same && last ? [last] : (action.targets ?? []);
  let targets = ids.map(String).map(seen).filter((x): x is Token => !!x);
  let cells: [number, number][] | undefined;
  if (area && at) {
    cells = areaCells(area, area.from === 'yo' ? t : null, at, c.map);
    targets = tokensIn(cells, targets);
    if (area.from === 'punto') reach({ x: Math.floor(at.x), y: Math.floor(at.y), size: 1 }, t, 'Ese punto');
  } else {
    if (!targets.length) return d.fail('Elige un objetivo');
    targets = targets.slice(0, 1);
    reach(targets[0], t, targets[0].name);
    if (strict && !inSight(c.map, t, targets[0])) return d.fail(`Hay una pared entre ${t.name} y ${targets[0].name}`);
  }
  const ch = casterOf(c, t);
  if (!ch) return d.fail('Quien lo lanzó ya no está');
  spend(c, t, use.cost, d.fail);
  const fx: SpellFx = { name: e.name, by: t.name, kind: rule.fx, type: rule.damageType, color: e.color, from: center(t), to: cells && at ? [{ ...at, size: 1 }] : targets.map(center), radius: rule.radius ? rule.radius / c.map.feetPerCell : 0, cells };
  d.say({ text: `✨ ${t.name}: ${e.name} (${use.label.toLowerCase()}).`, fx }, whisper);
  resolveSpell(c, { spell: rule, ch, caster: t, slot: e.level, dice: e.dice, targets, whisper, mode: action.mode, effect: e, again: true }, d);
}
