// Lo que se hace en un turno: ataques, acciones básicas, movimiento y rasgos. Aquí se gasta la acción, la adicional
// o la reacción, se comprueba el alcance y se aplican los efectos.
import type { Action, Campaign, Character, RollMode, SpellFx, Token } from '../shared/types.ts';
import { critDamage, formatMod } from '../shared/dice.ts';
import { ABILITY_LABEL, abilityMod, skillBonus } from '../shared/rules.ts';
import { levelIn, norm } from '../shared/classes.ts';
import { featuresOf, PROMPTED_FEATURES, resourcesOf } from '../shared/features.ts';
import { areaCells, tokensIn } from '../shared/areas.ts';
import { casterOf } from '../shared/casters.ts';
import { isMultiattack, readAction, type MoveInfo } from '../shared/monsterActions.ts';
import { pathCost, ruleOf, stepsTo } from '../shared/zones.ts';
import {
  acOf, attackEdge, attacksOf, attacksPerAction, BASIC_ACTIONS, characterOf, COST_LABEL, distanceFeet, freshTurn, isLight, legendLeft, limited, monsterOf, movementLeft, moveFactor,
  sideOf, speedOf, turnOf, whyNotAttack, type AttackOption, type Cost,
} from '../shared/turns.ts';
import {
  addCondition, center, cuttingWords, defend, dropCondition, harm, hasFeature, immuneTo, notes, reactionSlot, rollSave, saveOrHarm, spend, touch, useResource, useSlot, resourceLeft, ready, sees,
  type Hit, type TurnDeps,
} from './combat.ts';
import { crossZones, endEffect, mark, newEffect } from './effects.ts';
import { blessing, castSpell, hexDice } from './spells.ts';
import { search, trapPath } from './explore.ts';
import { pop } from './pops.ts';
import { inSight, pathBlocked } from '../shared/vision.ts';

export type { TurnDeps } from './combat.ts';

/** Como `spend`, pero un ataque consume antes los golpes pendientes. Devuelve cuántos quedan. */
function spendAttack(c: Campaign, t: Token, cost: Cost, fail: (msg: string) => never, a?: AttackOption): number {
  const why = whyNotAttack(c, t, cost, a);
  if (why) fail(why);
  if (!limited(c, t)) return 0;
  if (a?.legend) {
    touch(t).legend = (t.turn?.legend ?? 0) + a.legend;
    return 0;
  }
  const key = cost === 'accion' ? 'attacks' : cost === 'adicional' ? 'bonusAttacks' : null;
  if (key && turnOf(t)[key] > 0) touch(t)[key] -= 1;
  else {
    // La acción de más que da Acelerar es un solo golpe
    const single = cost === 'accion' && turnOf(t).action && turnOf(t).haste && turnOf(t).extraActions === 1;
    spend(c, t, cost, fail);
    if (key === 'attacks') t.turn!.attacks = single ? 0 : attacksPerAction(characterOf(c, t), monsterOf(c, t)) - 1;
    if (single) t.turn!.haste = false;
  }
  if (cost === 'accion') {
    t.turn!.attacked = true;
    if (a && isLight(a)) t.turn!.light = true;
  }
  return key ? t.turn![key] : 0;
}

/** Combina lo elegido en la barra con lo que imponen los estados. */
export function rollExpr(mode: RollMode | undefined, adv: boolean, dis: boolean) {
  const a = adv || mode === 'ventaja';
  const b = dis || mode === 'desventaja';
  return a === b ? '1d20' : a ? '2d20kh1' : '2d20kl1';
}

function dropAfterAttack(c: Campaign, t: Token) {
  const kept = c.effects?.some((e) => e.spell === 'invisibilidad-mejorada' && e.marks?.some(([id]) => id === t.id));
  dropCondition(t, 'Escondido', 'Santuario', 'Ayudado', 'Preparado', ...(kept ? [] : ['Invisible']));
}

function pickTarget(c: Campaign, me: Token, id: string | undefined, d: TurnDeps) {
  const b = id ? c.tokens.find((t) => t.id === id && !t.prop) : undefined;
  if (id && (!b || !d.canSee(b))) return d.fail('Objetivo no encontrado');
  if (b && b.id === me.id) return d.fail('Elige otro objetivo');
  return b;
}

function inReach(c: Campaign, a: Token, b: Token, max: number, what: string, d: TurnDeps) {
  if (!limited(c, a) || !a.onMap || !b.onMap) return;
  const dist = distanceFeet(a, b, c.map.feetPerCell);
  if (dist > max) d.fail(`${b.name} está a ${dist} pies y ${what} llega a ${max}`);
  if (!inSight(c.map, a, b)) d.fail(`Hay una pared entre ${a.name} y ${b.name}`);
}

/** Antes de que el golpe entre: duplicados, palabras cortantes y la reacción de quien lo recibe. */
export function guard(c: Campaign, a: Token, b: Token, h: Omit<Hit, 'ac'>, d: TurnDeps) {
  let { total } = h;
  let def = { ac: 0, half: false, less: 0 };
  const images = c.effects?.find((e) => e.spell === 'imagen-multiple' && e.caster === b.id && (e.n ?? 0) > 0);
  if (images && !a.conditions.includes('Cegado') && d.rng(20) >= [0, 11, 8, 6][images.n!]) {
    const ch = characterOf(c, b);
    const gone = h.natural || total >= 10 + (ch ? abilityMod(ch.abilities.dex) : b.initMod);
    if (gone) images.n! -= 1;
    return { total, hit: false, def, note: `golpea un duplicado de ${b.name}${gone ? ` y lo destruye (quedan ${images.n})` : ''}` };
  }
  if (!h.natural) total -= cuttingWords(c, a, total, acOf(c, b), d);
  let hit = h.natural || total >= acOf(c, b);
  if (hit) {
    const ac = acOf(c, b);
    def = defend(c, b, a, { ...h, total, ac }, d);
    hit = h.natural || total >= ac + def.ac;
  }
  return { total, hit, def, note: '' };
}

/** Tirada de ataque con su daño, sin gastar nada: la usan los ataques normales y las reacciones. Devuelve si dio. */
export function strike(c: Campaign, t: Token, a: AttackOption, b: Token | undefined, d: TurnDeps, o: { mode?: RollMode; whisper: boolean; how: string }): boolean {
  const { whisper } = o;
  // Santuario: hay que superar una salvación para poder atacar
  if (b?.conditions.includes('Santuario')) {
    const e = c.effects?.find((x) => x.spell === 'santuario' && x.marks?.some(([id]) => id === b.id));
    if (e) {
      const s = rollSave(c, t, 'wis', e.dc, d.rng, { magic: true, d, why: 'Santuario' });
      d.say({ text: `${t.name} intenta atacar a ${b.name}, protegido por Santuario: SAB CD ${e.dc}, ${s.text}${s.ok ? '' : '. Pierde el ataque'}.` }, whisper);
      if (!s.ok) return false;
    }
  }
  const melee = a.reach <= 10;
  const edge = b ? attackEdge(c, t, b, a.reach) : { adv: t.conditions.includes('Ayudado') ? ['ayudado'] : [], dis: [], autoCrit: false };
  const expr = rollExpr(o.mode, edge.adv.length > 0, edge.dis.length > 0);
  const why = [edge.adv.length && `ventaja: ${edge.adv.join(', ')}`, edge.dis.length && `desventaja: ${edge.dis.join(', ')}`].filter(Boolean).join(' · ');
  const fx: SpellFx | undefined =
    b && t.onMap && b.onMap
      ? { name: a.name, by: t.name, kind: melee ? 'tajo' : 'proyectil', type: a.damageType || undefined, quiet: true, color: melee ? '#f4ead2' : '#e6d3a8', from: center(t), to: [center(b)], radius: 0 }
      : undefined;
  d.say({ text: `⚔ ${t.name} ataca${b ? ` a ${b.name}` : ''} con ${a.name} (${o.how})${why ? ` — ${why}` : ''}.`, fx }, whisper);

  const ch = characterOf(c, t);
  const sword = t.conditions.includes('Arma mágica') ? (c.effects?.find((e) => e.spell === 'arma-magica' && e.marks?.some(([id]) => id === t.id))?.level ?? 2) : 0;
  const magic = sword ? (sword >= 6 ? 3 : sword >= 4 ? 2 : 1) : 0;
  const roll = (why = '') => d.roll(expr + formatMod(a.toHit + magic) + blessing(t), `${t.name}: ${a.name} — ataque${why}`, whisper);
  let r = roll();
  if (r.crit === 'miss' && hasFeature(c, t, 'afortunado (mediano)')) r = roll(' (afortunado)');
  const feats = ch ? featuresOf(ch).map((f) => f.name) : [];
  const critFrom = feats.includes('Crítico superior') ? 18 : feats.includes('Crítico mejorado') ? 19 : 20;
  const natural = r.crit === 'hit' || (r.crit !== 'miss' && r.terms[0].kept[0] >= critFrom);
  let total = r.total;
  let hit = natural || (r.crit !== 'miss' && (!b || total >= acOf(c, b)));
  const ally = b && c.tokens.some((x) => x !== t && x.onMap && !x.prop && x.hp > 0 && x.kind !== 'object' && sideOf(x) !== sideOf(b) && !x.conditions.includes('Inconsciente') && distanceFeet(x, b, c.map.feetPerCell) <= 5);
  const adv = expr.includes('kh');
  const dis = expr.includes('kl');
  dropAfterAttack(c, t);
  let def = { ac: 0, half: false, less: 0 };
  let dodge = '';
  if (b && hit) {
    const g = guard(c, t, b, { total, natural, melee, weapon: true, type: a.damageType, name: a.name }, d);
    ({ total, hit, def } = g);
    dodge = g.note;
  }
  if (!hit) {
    if (b) {
      pop(b, 'falla', 'Falla', whisper);
      d.say({ text: `${b.name}: ${dodge || `falla (${total})`}` }, whisper);
    }
    return false;
  }
  if (!a.damage) return true;

  const crit = natural || edge.autoCrit;
  const parts = [a.damage];
  const more: string[] = [];
  const add = (dice: string, name: string) => {
    parts.push(dice);
    more.push(name);
  };
  const rage = ch ? levelIn(ch, 'barbaro') || ch.level : 0;
  if (ch && t.conditions.includes('Furia') && melee) parts.push(String(rage >= 16 ? 4 : rage >= 9 ? 3 : 2));
  if (magic) parts.push(String(magic));
  if (t.conditions.includes('Favor divino')) add('1d4', 'favor divino');
  // Rasgos que solo valen una vez por turno
  const once = (id: string, dice: string) => {
    if (!ch || t.turn?.once?.includes(id) || !hasFeature(c, t, id)) return;
    add(dice, id);
    if (limited(c, t)) t.turn = { ...turnOf(t), once: [...(t.turn?.once ?? []), id] };
  };
  const charged = b && c.effects?.find((e) => e.caster === t.id && ruleOf(e)?.smite && (melee || ruleOf(e)!.smite!.any));
  if (charged?.dice) add(charged.dice, charged.name.toLowerCase());
  if (b && ch) {
    if (b.hp < b.maxHp) once('presa del cazador', '1d8');
    once('golpe divino', levelIn(ch, 'clerigo') >= 14 ? '2d8' : '1d8');
    if (melee && hasFeature(c, t, 'castigo divino mejorado')) add('1d8', 'castigo mejorado');
    // Castigo divino: se decide al ver que el golpe entró
    if (melee && limited(c, t) && hasFeature(c, t, 'castigo divino')) {
      const left = [1, 2, 3, 4, 5].filter((n) => (ch.slots?.[n - 1] ?? 0) > (ch.slotsUsed?.[n - 1] ?? 0));
      const holy = /no.?muert|infernal|demonio|diablo/i.test(monsterOf(c, b)?.type ?? '') ? 1 : 0;
      const dice = (n: number) => `${Math.min(5, n + 1) + holy}d8`;
      const pick = left.length
        ? d.ask({ t, key: 'castigo', free: true, title: `¿Castigo divino contra ${b.name}?`, text: `El golpe${natural || edge.autoCrit ? ' crítico' : ''} entra. Gasta un espacio para sumar daño radiante.`, options: left.slice(0, 4).map((n) => ({ id: String(n), name: `Con nivel ${n}`, text: `+${dice(n)} radiante` })) })
        : null;
      if (pick) {
        useSlot(ch, t, 'castigo-divino', Number(pick));
        add(dice(Number(pick)), `castigo divino nv. ${pick}`);
      }
    }
  }
  if (b) {
    const hex = hexDice(c, t, b, true);
    if (hex) add(hex, 'marca');
    // Ataque furtivo: una vez por turno, con ventaja o un aliado pegado al objetivo
    const sneak = ch && featuresOf(ch).find((f) => f.id === 'ataque furtivo');
    const fine = !melee || isLight(a) || /estoque|florete|l[aá]tigo/i.test(a.name);
    if (sneak && fine && a.id !== 'desarmado' && !t.turn?.sneak && !dis && (adv || ally) && sneak.effect?.kind === 'dice') {
      add(sneak.effect.dice(ch), 'ataque furtivo');
      if (limited(c, t)) t.turn = { ...turnOf(t), sneak: true };
    }
  }
  if (melee && t.conditions.includes('Carga elemental')) {
    add('1d6', 'elemento absorbido');
    dropCondition(t, 'Carga elemental');
  }
  const dice = parts.join('+').replace(/\+-/g, '-');
  const applies = !!b && d.canControl(b);
  const brutal = crit && melee && rage && hasFeature(c, t, 'critico brutal') ? `+${rage >= 17 ? 3 : rage >= 13 ? 2 : 1}d${/d(\d+)/.exec(a.damage)?.[1] ?? 6}` : '';
  if (brutal) more.push('crítico brutal');
  let n = Math.max(0, d.roll(crit ? critDamage(dice) + brutal : dice, `${t.name}: ${a.name} — ${a.damageType || 'daño'}${crit ? ' (crítico)' : ''}`, whisper, applies).total);
  if (!b) return true;
  n = Math.max(0, Math.floor(n / (def.half ? 2 : 1)) - def.less);
  if (t.conditions.includes('Debilitado')) {
    n = Math.floor(n / 2);
    more.push('debilitado');
  }
  if (crit) pop(b, 'critico', '¡Crítico!', whisper);
  const h = harm(c, b, n, a.damageType, d, { asked: true, by: t, name: a.name, magic: magic > 0 });
  const cut = [def.half && 'mitad', def.less > 0 && `−${def.less}`, h.note, ...more].filter(Boolean).join(', ');
  // Lo que trae el golpe: «deberá superar una salvación o será derribado»
  let rider = '';
  const act = a.text ? readAction(monsterOf(c, t)!.actions.find((x) => x.name === a.id)!) : null;
  if (act?.save && act.condition && b.hp > 0 && !immuneTo(c, b, act.condition)) {
    const s = rollSave(c, b, act.save.ability, act.save.dc, d.rng, { d, why: a.name });
    if (!s.ok && applies) afflict(c, t, b, act, a.name, d);
    rider = ` · salvación CD ${act.save.dc} ${s.text}${s.ok ? '' : `, ${act.condition.toLowerCase()}`}`;
  }
  if (charged) {
    const s = ruleOf(charged)!.smite!;
    if (s.condition && b.hp > 0 && (!s.limit || b.hp <= s.limit) && !immuneTo(c, b, s.condition)) {
      const r = s.save ? rollSave(c, b, s.save, charged.dc, d.rng, { magic: true, d, why: charged.name, against: s.condition }) : null;
      if (!r?.ok && applies) afflict(c, t, b, { condition: s.condition, rounds: s.rounds, range: 5, save: s.save ? { ability: s.save, dc: charged.dc, again: s.again } : undefined } as MoveInfo, charged.name, d);
      rider += ` · ${charged.name}${r ? `: ${r.text}` : ''}${r?.ok ? '' : `, ${s.condition.toLowerCase()}`}`;
    }
    endEffect(c, charged);
  }
  d.say({ text: `${b.name}: ${crit ? '¡crítico!' : `impacta (${total})`}, ${h.n} de ${a.damageType || 'daño'}${cut ? ` (${cut})` : ''}${b.hp === 0 ? ' y cae' : ''}${applies ? '' : ' (lo aplica el DM)'}${rider}` }, whisper);
  if (applies) afterHit(c, t, b, h.n, melee, d);
  return true;
}

/** Estado que deja una acción de monstruo; si se repite la salvación, queda como efecto activo. */
function afflict(c: Campaign, t: Token, b: Token, info: MoveInfo, name: string, d: TurnDeps) {
  if (!info.condition || !d.canControl(b)) return;
  if (!info.save?.again) return addCondition(b, info.condition, info.rounds);
  const spell = { id: `m-${norm(name).replace(/[^a-z0-9]+/g, '-')}`, name, level: 0, time: 'Acción' as const, range: info.range, text: '', target: 'many' as const, save: info.save.ability, condition: info.condition, rounds: info.rounds ?? 10, again: true, fx: 'aura' as const, color: '#c86a6a' };
  let e = c.effects?.find((x) => x.caster === t.id && x.spell === spell.id);
  if (!e) c.effects = [...(c.effects ?? []), (e = newEffect(spell, t, { level: 0, atk: 0, dc: info.save.dc, dice: '', own: true }))];
  mark(e, spell, b, d);
}

const meleeOf = (c: Campaign, t: Token) => (t.summon?.calm ? [] : attacksOf(c, t).filter((a) => a.reach <= 15 && a.max <= 60 && !a.legend && !a.bonus && !/distancia/i.test(a.text)));

/** Ofrece un golpe con la reacción. Devuelve si dio, o null si no lo usó. */
function offerSwing(c: Campaign, o: Token, t: Token, q: { key: string; title: string; text: string }, d: TurnDeps): boolean | null {
  const list = meleeOf(c, o).filter((a) => distanceFeet(o, t, c.map.feetPerCell) <= a.reach);
  if (!list.length) return null;
  const pick = d.ask({ t: o, ...q, options: list.slice(0, 4).map((a) => ({ id: a.id, name: a.name, text: `${formatMod(a.toHit)} al ataque${a.damage ? ` · ${a.damage}${a.damageType ? ` ${a.damageType}` : ''}` : ''}` })) });
  const a = pick && list.find((x) => x.id === pick);
  if (!a) return null;
  spend(c, o, 'reaccion', d.fail);
  return strike(c, o, a, t, d.as(o), { whisper: o.hidden || t.hidden, how: q.key === 'oportunidad' ? 'ataque de oportunidad' : 'reacción' });
}

/** Después de recibir daño: represalia, reprensión infernal y escudo de repulsión. */
export function afterHit(c: Campaign, a: Token, b: Token, dmg: number, melee: boolean, d: TurnDeps) {
  // Armadura de Agathys y Escudo de fuego: devuelven el golpe sin gastar nada
  const skin = melee && a.hp > 0 && distanceFeet(a, b, c.map.feetPerCell) <= 5 && c.effects?.find((e) => e.caster === b.id && ruleOf(e)?.thorns);
  if (skin) {
    const rule = ruleOf(skin)!;
    const by = d.as(b);
    const back = /d/.test(rule.thorns!) ? by.roll(rule.thorns!, `${skin.name} → ${a.name}`, a.hidden || b.hidden, true).total : Number(rule.thorns) + (rule.thornsUp ?? 0) * (skin.level - rule.level);
    const h = harm(c, a, back, rule.damageType ?? '', { ...by, canControl: () => true }, { magic: true, by: b, name: skin.name });
    d.say({ text: `${skin.name} le devuelve ${h.n} de ${rule.damageType} a ${a.name}.` }, a.hidden || b.hidden);
  }
  if (dmg <= 0 || b.hp <= 0 || a.hp <= 0 || !ready(c, b) || !sees(c, b, a) || sideOf(a) === sideOf(b)) return;
  const far = distanceFeet(a, b, c.map.feetPerCell);
  const ch = characterOf(c, b);
  const swing = far <= 5 && hasFeature(c, b, 'represalia') ? meleeOf(c, b).find((x) => x.reach >= far) : undefined;
  const slot = far <= 60 ? reactionSlot(c, b, 'reprension-infernal') : null;
  const options = [
    ...(swing ? [{ id: 'represalia', name: 'Represalia', text: `Le devuelves un golpe con ${swing.name}` }] : []),
    ...(slot !== null ? [{ id: 'reprension', name: 'Reprensión infernal', text: `${2 + Math.max(0, slot - 1)}d10 de fuego, mitad si supera DES${slot ? `. Gasta un espacio de nivel ${slot}` : ''}` }] : []),
    ...(melee && ch && hasFeature(c, b, 'escudo de repulsion') && resourceLeft(ch, 'repulsion') ? [{ id: 'repulsion', name: 'Escudo de repulsión', text: `Empujas a ${a.name} 15 pies. Gasta una carga` }] : []),
  ];
  if (!options.length) return;
  const pick = d.ask({ t: b, key: 'respuesta', title: `${a.name} te hizo ${dmg} de daño`, text: '¿Respondes con tu reacción?', options });
  if (pick === 'represalia') {
    spend(c, b, 'reaccion', d.fail);
    strike(c, b, swing!, a, d.as(b), { whisper: a.hidden || b.hidden, how: 'represalia' });
  } else if (pick === 'reprension') castSpell(c, casterOf(c, b)!, { characterId: '', spellId: 'reprension-infernal', slot: slot || 1, targets: [a.id] }, d.as(b), { caster: b, prompted: true });
  else if (pick === 'repulsion') {
    spend(c, b, 'reaccion', d.fail);
    useResource(ch!, 'repulsion');
    d.say({ text: `🛡 ${b.name} activa el Escudo de repulsión: ${a.name} retrocede ${push(c, b, a, 3) * c.map.feetPerCell} pies.` }, a.hidden || b.hidden);
  }
}

/** Empuja una ficha en línea recta mientras haya sitio. Devuelve las casillas recorridas. */
function push(c: Campaign, from: Token, t: Token, cells: number): number {
  const dx = Math.sign(t.x + t.size / 2 - from.x - from.size / 2);
  const dy = Math.sign(t.y + t.size / 2 - from.y - from.size / 2);
  let n = 0;
  for (; n < cells; n++) {
    const [x, y] = [t.x + dx, t.y + dy];
    if (x < 0 || y < 0 || x + t.size > c.map.cols || y + t.size > c.map.rows || pathBlocked(c.map, t, x, y)) break;
    if (c.tokens.some((o) => o !== t && o.onMap && !o.prop && o.kind !== 'object' && o.hp > 0 && x < o.x + o.size && o.x < x + t.size && y < o.y + o.size && o.y < y + t.size)) break;
    Object.assign(t, { x, y });
  }
  if (n && t.turn) delete t.turn.undo;
  return n;
}

export function attack(c: Campaign, t: Token, action: Extract<Action, { type: 'turn/attack' }>, d: TurnDeps) {
  const a = attacksOf(c, t).find((x) => x.id === action.attack);
  if (!a) return d.fail('Ese ataque no existe');
  const as: Cost = ['accion', 'adicional', 'reaccion'].includes(action.as) ? action.as : 'accion';
  if (as === 'reaccion' && !d.gm && limited(c, t) && !t.conditions.includes('Preparado'))
    return d.fail('Con la reacción solo se ataca cuando la mesa lo ofrece (oportunidad) o si antes usaste Preparar');
  const b = pickTarget(c, t, action.targetId, d);
  if (b) inReach(c, t, b, a.max, a.name, d);
  const left = spendAttack(c, t, as, d.fail, a);
  const pending = left ? `, ${left === 1 ? 'queda 1 golpe' : `quedan ${left} golpes`}` : '';
  strike(c, t, a, b, d, { mode: action.mode, whisper: !!action.whisper || t.hidden || !!b?.hidden, how: `${a.legend ? 'legendaria' : COST_LABEL[as].toLowerCase()}${pending}` });
  if (!b) return;
  // Centinela: castiga a quien ataca a un compañero a su lado
  for (const o of c.tokens)
    if (o !== b && o !== t && t.hp > 0 && o.onMap && !o.prop && sideOf(o) !== sideOf(t) && sideOf(o) === sideOf(b) && hasFeature(c, o, 'centinela') && ready(c, o) && sees(c, o, t) && distanceFeet(o, t, c.map.feetPerCell) <= 5)
      offerSwing(c, o, t, { key: 'centinela', title: `Centinela: ${t.name} atacó a ${b.name}`, text: 'Puedes golpearlo con tu reacción.' }, d);
}

function grantBasic(c: Campaign, t: Token, what: string, d: TurnDeps, whisper: boolean): string {
  if (what === 'esprintar' || what === 'velocidad') {
    const n = speedOf(c, t);
    if (limited(c, t)) touch(t).extraMove += n;
    return `+${n} pies de movimiento`;
  }
  if (what === 'retirada') {
    if (limited(c, t)) touch(t).disengaged = true;
    return 'no provoca ataques de oportunidad este turno';
  }
  if (what === 'esquivar') {
    addCondition(t, 'Esquivando', 1);
    return 'lo atacan con desventaja hasta su próximo turno';
  }
  if (what === 'buscar') return search(c, t, d, whisper);
  if (what === 'esconderse') {
    const ch = characterOf(c, t);
    const mon = monsterOf(c, t);
    d.roll(`1d20${formatMod(ch ? skillBonus(ch, 'sigilo') : mon ? abilityMod(mon.abilities.dex) : 0)}`, `${t.name}: Sigilo`, whisper);
    addCondition(t, 'Escondido');
    return 'se esconde (si alguien lo ve, quita el estado)';
  }
  return '';
}

/** Atletismo del que ataca; al defenderse vale el mejor entre Atletismo y Acrobacias. */
function grapple(c: Campaign, t: Token, defending: boolean) {
  const ch = characterOf(c, t);
  const ab = monsterOf(c, t)?.abilities;
  const str = ch ? skillBonus(ch, 'atletismo') : ab ? abilityMod(ab.str) : 0;
  const dex = ch ? skillBonus(ch, 'acrobacias') : ab ? abilityMod(ab.dex) : 0;
  return defending ? Math.max(str, dex) : str;
}

export function act(c: Campaign, t: Token, action: Extract<Action, { type: 'turn/act' }>, d: TurnDeps) {
  const whisper = !!action.whisper || t.hidden;
  const id = String(action.act);

  if (id === 'levantarse') {
    if (!t.conditions.includes('Derribado')) return d.fail(`${t.name} no está derribado`);
    if (limited(c, t)) {
      if (c.combat.turnTokenId !== t.id) return d.fail(`No es el turno de ${t.name}`);
      const half = Math.ceil(speedOf(c, t) / 2);
      if (!half) return d.fail(`${t.name} no puede moverse`);
      if (movementLeft(c, t) < half) return d.fail(`Levantarse cuesta ${half} pies y le quedan ${movementLeft(c, t)}`);
      touch(t).moved += half;
    }
    dropCondition(t, 'Derribado');
    return d.say({ text: `${t.name} se levanta.` }, whisper);
  }

  // Salvación de muerte: se tira y se apunta sola
  if (id === 'muerte') {
    if (t.kind !== 'pc' || t.hp > 0) return d.fail(`${t.name} no la necesita`);
    if (limited(c, t) && c.combat.turnTokenId !== t.id) return d.fail(`No es el turno de ${t.name}`);
    if (t.deathSaves.success >= 3) return d.fail(`${t.name} ya está estable`);
    if (t.deathSaves.fail >= 3) return d.fail(`${t.name} ya no puede tirar`);
    if (limited(c, t)) {
      if (turnOf(t).action) return d.fail('Ya tiró su salvación este turno');
      touch(t).action = true;
    }
    const r = d.roll('1d20', `${t.name}: salvación de muerte`, whisper);
    if (r.crit === 'hit') {
      d.damage(t, -1);
      return d.say({ text: `${t.name} saca un 20: recupera 1 PG y vuelve en sí.` }, whisper);
    }
    const ok = r.total >= 10;
    const s = { ...t.deathSaves };
    if (ok) s.success = Math.min(3, s.success + 1);
    else s.fail = Math.min(3, s.fail + (r.crit === 'miss' ? 2 : 1));
    t.deathSaves = s;
    pop(t, ok ? 'estado' : 'falla', ok ? `Éxito ${s.success}/3` : `Fallo ${s.fail}/3`, whisper);
    const end = s.success === 3 ? ' Queda estable.' : s.fail === 3 ? ' Muere.' : '';
    return d.say({ text: `${t.name}: salvación de muerte ${r.total}, ${ok ? `éxito (${s.success}/3)` : `fallo (${s.fail}/3)`}.${end}` }, whisper);
  }

  if (id.startsWith('m:')) return monsterMove(c, t, id.slice(2), action, whisper, d);

  const def = BASIC_ACTIONS.find((x) => x.id === id);
  if (!def) return d.fail('Esa acción no existe');
  const target = ['agarrar', 'empujar', 'ayudar'].includes(id) ? pickTarget(c, t, action.targets?.[0], d) : undefined;
  if (id === 'agarrar' || id === 'empujar') {
    if (!target) return d.fail('Elige un objetivo');
    inReach(c, t, target, 5, def.name.toLowerCase(), d);
    if (target.size > t.size + 1) return d.fail(`${target.name} es demasiado grande`);
    spendAttack(c, t, 'accion', d.fail);
    const secret = whisper || target.hidden;
    const mine = d.roll(`1d20${formatMod(grapple(c, t, false))}`, `${t.name}: ${def.name} — Atletismo`, secret).total;
    const theirs = d.rng(20) + grapple(c, target, true);
    const ok = mine > theirs;
    const cond = id === 'agarrar' ? 'Agarrado' : 'Derribado';
    if (ok && d.canControl(target)) addCondition(target, cond);
    return d.say({ text: `${t.name} intenta ${def.name.toLowerCase()} a ${target.name}: ${mine} contra ${theirs}, ${ok ? `queda ${cond.toLowerCase()}` : 'resiste'}.` }, secret);
  }

  if (id === 'zafarse') {
    const held = t.conditions.find((x) => x === 'Apresado' || x === 'Agarrado');
    if (!held) return d.fail(`${t.name} no está agarrado ni apresado`);
    spend(c, t, 'accion', d.fail);
    const e = c.effects?.find((x) => x.marks?.some(([m, n]) => m === t.id && n === held));
    const dc = e?.dc ?? 13;
    const r = d.roll(`1d20${formatMod(grapple(c, t, true))}`, `${t.name}: zafarse contra CD ${dc}`, whisper);
    if (r.total >= dc) dropCondition(t, held);
    return d.say({ text: `${t.name} ${r.total >= dc ? `se suelta: ya no está ${held.toLowerCase()}` : 'no logra soltarse'} (${r.total} contra CD ${dc}).` }, whisper);
  }

  spend(c, t, 'accion', d.fail);
  if (id === 'preparar') addCondition(t, 'Preparado', 1);
  if (target) addCondition(target, 'Ayudado');
  const extra = grantBasic(c, t, id, d, whisper);
  d.say({ text: `${t.name}: ${def.name}${target ? ` a ${target.name}` : ''}${extra ? ` — ${extra}` : ''}.` }, whisper);
}

/** Acción especial de un monstruo: recarga, usos, salvación, daño y estado según su texto. */
function monsterMove(c: Campaign, t: Token, name: string, action: Extract<Action, { type: 'turn/act' }>, whisper: boolean, d: TurnDeps) {
  const m = monsterOf(c, t);
  const a = m?.actions.find((x) => x.name === name);
  if (!a) return d.fail('Esa acción no existe');
  if (isMultiattack(a)) return d.fail('El ataque múltiple ya está incluido: elige Atacar y da todos los golpes con la misma acción');
  const info = readAction(a);
  const strict = limited(c, t);
  if (strict && /^parada/i.test(name)) return d.fail('La mesa ofrece la Parada sola cuando un golpe está por dar');
  if (strict && t.spent?.[`r:${name}`]) return d.fail(`${name.replace(/ \(.*/, '')} todavía no se recargó`);
  if (info.uses && (t.spent?.[`u:${name}`] ?? 0) >= info.uses) return d.fail(`${t.name} ya no tiene usos de ${name}`);
  // Objetivos: los del área colocada, o los elegidos
  const at = action.at && Number.isFinite(action.at.x) && Number.isFinite(action.at.y) ? { x: Number(action.at.x), y: Number(action.at.y) } : center(t);
  const cells = info.area && t.onMap ? areaCells(info.area, t, at, c.map) : undefined;
  let targets = c.tokens.filter((b) => b !== t && !b.prop && action.targets?.includes(b.id) && d.canSee(b));
  if (cells) targets = tokensIn(cells, targets);
  else if (!info.many) targets = targets.slice(0, 1);
  if (!cells) for (const b of targets) inReach(c, t, b, info.range, name, d);
  if (info.legend) {
    if (strict) {
      if (c.combat.turnTokenId === t.id) return d.fail('Las acciones legendarias se usan al final del turno de otra criatura');
      const left = legendLeft(m, t);
      if (left < info.legend) return d.fail(`${t.name} ${left ? `solo tiene ${left}` : 'no tiene'} acciones legendarias hasta su próximo turno`);
      touch(t).legend = (t.turn?.legend ?? 0) + info.legend;
    }
  } else spend(c, t, info.cost, d.fail);
  if (info.recharge) t.spent = { ...t.spent, [`r:${name}`]: 1 };
  if (info.uses) t.spent = { ...t.spent, [`u:${name}`]: (t.spent?.[`u:${name}`] ?? 0) + 1 };

  const fx: SpellFx | undefined = t.onMap && (cells || targets.length)
    ? { name, by: t.name, kind: cells ? 'onda' : info.dice ? 'proyectil' : 'aura', type: info.type || undefined, color: '#e8a05a', from: center(t), to: targets.map(center), radius: 0, cells } : undefined;
  d.say({ text: `✦ ${t.name} usa ${name} (${info.legend ? 'legendaria' : COST_LABEL[info.cost].toLowerCase()}).`, fx }, whisper);
  const lines: string[] = [];
  if (info.heal) {
    const n = d.roll(info.heal, `${t.name}: ${name} — curación`, whisper, targets.length > 0).total;
    for (const b of targets.length ? targets : [t]) {
      if (d.canControl(b)) d.damage(b, -n);
      lines.push(`${b.name} recupera ${n} PG`);
    }
  } else {
    const dmg = info.dice ? d.roll(info.dice, `${t.name}: ${name}${info.type ? ` — ${info.type}` : ''}`, whisper, targets.length > 0).total : 0;
    for (const b of targets) {
      if (!info.save) {
        const h = harm(c, b, dmg, info.type, d, { by: t, name });
        if (dmg) lines.push(`${b.name}: ${h.n} de ${info.type || 'daño'}`);
        continue;
      }
      const s = saveOrHarm(c, b, { ability: info.save.ability, dc: info.save.dc, dmg, type: info.type, onSave: info.save.half ? 'mitad' : 'nada', name: `${name} de ${t.name}`, by: t }, d);
      const immune = info.condition && immuneTo(c, b, info.condition);
      if (s.failed && !immune) afflict(c, t, b, info, name, d);
      lines.push(`${b.name}: ${notes(s.text, s.failed && !immune && info.condition?.toLowerCase())}`);
    }
  }
  if (lines.length) d.say({ text: lines.join(' · ') }, whisper);
}

export function useFeature(c: Campaign, ch: Character, action: Extract<Action, { type: 'feature/use' }>, d: TurnDeps) {
  const f = featuresOf(ch).find((x) => x.id === norm(String(action.feature)));
  if (!f) return d.fail('Ese personaje no tiene ese rasgo');
  if (!f.cost) return d.fail(`${f.name} es un rasgo pasivo`);
  const me = c.tokens.find((t) => t.kind === 'pc' && t.refId === ch.id);
  const e = f.effect;
  const strict = !!me && limited(c, me);
  if (strict && PROMPTED_FEATURES.includes(f.id)) return d.fail(`${f.name}: la mesa lo ofrece o lo aplica sola cuando toca`);
  if (strict && f.id === 'ataque furtivo' && me.turn?.sneak) return d.fail('Ya hizo su ataque furtivo este turno');

  // Objetivos
  const ids = Array.isArray(action.targets) ? action.targets : [];
  const wants = e && 'who' in e ? e.who : e?.kind === 'pool' ? 'uno' : 'yo';
  let targets = wants === 'yo' ? (me ? [me] : []) : c.tokens.filter((t) => ids.includes(t.id) && !t.prop && d.canSee(t));
  if (wants === 'uno') targets = targets.slice(0, 1);
  if (wants !== 'yo' && !targets.length) return d.fail(`Elige ${wants === 'uno' ? 'un objetivo' : 'los objetivos'} para ${f.name}`);
  if (me && wants !== 'yo') for (const t of targets) if (t !== me) inReach(c, me, t, (e && 'range' in e && e.range) || 5, f.name, d);

  if (strict && ['rafaga de golpes', 'golpe aturdidor'].includes(f.id) && !turnOf(me).attacked) return d.fail(`${f.name} exige haber atacado antes con la acción`);

  // Coste en recursos
  const res = f.resource ? resourcesOf(ch).find((r) => r.id === f.resource) : undefined;
  let cost = f.use ?? 1;
  if (f.resource) {
    if (!res) return d.fail(`${ch.name} todavía no tiene ${f.name}`);
    if (e?.kind === 'pool') cost = Math.max(1, Math.min(res.left, Math.round(Number(action.amount) || 1)));
    if (res.left < cost) return d.fail(`No quedan usos de ${res.name}`);
  }
  if (me) spend(c, me, f.cost, d.fail);
  if (res) ch.resUsed = { ...(ch.resUsed ?? {}), [res.id]: res.used + cost };

  const whisper = !!action.whisper || !!me?.hidden || targets.some((t) => t.hidden);
  const rest = res ? res.left - cost : 0;
  const info = [f.cost !== 'libre' && COST_LABEL[f.cost].toLowerCase(), res && `${cost} de ${res.name.toLowerCase()}, ${rest === 1 ? 'queda' : 'quedan'} ${rest}`].filter(Boolean).join(' · ');
  const fx: SpellFx | undefined =
    e && targets.length && targets[0].onMap ? { name: f.name, by: ch.name, kind: 'aura', color: res?.color ?? '#e8d9b0', from: me ? center(me) : null, to: targets.map(center), radius: 0 } : undefined;
  d.say({ text: `✦ ${ch.name} usa ${f.name}${info ? ` (${info})` : ''}.`, fx }, whisper);
  if (!e) return;

  const lines: string[] = [];
  const label = `${ch.name}: ${f.name}`;
  if (e.kind === 'cond') {
    for (const t of targets) {
      addCondition(t, e.condition, e.rounds);
      lines.push(`${t.name}: ${e.condition.toLowerCase()}`);
    }
  } else if (e.kind === 'heal') {
    const n = d.roll(e.dice(ch), `${label} — curación`, whisper, true).total;
    for (const t of targets) {
      d.damage(t, -n);
      lines.push(`${t.name} recupera ${n} PG`);
    }
  } else if (e.kind === 'pool') {
    for (const t of targets) {
      d.damage(t, -cost);
      lines.push(`${t.name} recupera ${cost} PG`);
    }
  } else if (e.kind === 'temp') {
    const n = Math.max(me?.tempHp ?? ch.tempHp, e.amount(ch));
    ch.tempHp = n;
    if (me) me.tempHp = n;
    lines.push(`${ch.name}: ${n} PG temporales`);
  } else if (e.kind === 'save') {
    const dc = e.dc(ch);
    const deadly = f.id === 'palma vibrante'; // aquí el daño es para quien supera la salvación
    const dmg = e.damage ? d.roll(e.damage(ch), `${label} — daño ${e.damageType ?? ''}`.trim(), whisper, targets.every(d.canControl)).total : 0;
    for (const t of targets) {
      let s: { failed: boolean; text: string };
      if (deadly) {
        const r = rollSave(c, t, e.ability, dc, d.rng, { d, why: f.name });
        const h = r.ok ? harm(c, t, dmg, e.damageType ?? '', d, { by: me, name: f.name }) : null;
        s = { failed: !r.ok, text: notes(r.text, h && `${h.n} de daño`) };
      } else s = saveOrHarm(c, t, { ability: e.ability, dc, dmg, type: e.damageType ?? '', onSave: e.half ? 'mitad' : 'nada', name: f.name, by: me }, d);
      const immune = !!e.condition && immuneTo(c, t, e.condition);
      if (s.failed && e.condition && !immune && d.canControl(t)) addCondition(t, e.condition, e.rounds);
      lines.push(`${t.name}: ${ABILITY_LABEL[e.ability]} CD ${dc}, ${notes(s.text, s.failed && (immune ? 'inmune' : e.condition?.toLowerCase()), s.failed && e.fail)}`);
    }
  } else if (e.kind === 'grant') {
    if (e.what === 'accion') {
      if (me && strict) touch(me).extraActions += 1;
      lines.push(`${ch.name} tiene una acción más este turno`);
    } else if (e.what === 'golpes') {
      if (me && strict) touch(me).bonusAttacks += e.n ?? 1;
      lines.push(`${(e.n ?? 1) === 1 ? 'Un golpe' : `${e.n} golpes`} como acción adicional: elige el ataque y «Adicional»`);
    } else if (me) lines.push(`${ch.name}: ${grantBasic(c, me, e.what, d, whisper)}`);
  } else d.roll(e.dice(ch), `${label} — ${e.label}`, whisper);
  if (lines.length) d.say({ text: lines.join(' · ') }, whisper);
}

/** Mueve una ficha respetando turno, velocidad y casillas ocupadas, con los ataques de oportunidad y las zonas que cruza. */
export function moveToken(c: Campaign, t: Token, x: number, y: number, d: TurnDeps) {
  if (d.walls && t.onMap && pathBlocked(c.map, t, x, y)) return d.fail('Hay una pared en el camino: rodéala en varios pasos');
  if (!t.onMap || (x === t.x && y === t.y)) return void Object.assign(t, { x, y });
  if (!c.combat.active) {
    const walk = stepsTo(t, x, y);
    const trap = trapPath(c, t, walk, d);
    const last = trap.path[trap.path.length - 1];
    if (last) Object.assign(t, trap.path.length < walk.length ? last : { x, y });
    return trap.fire?.();
  }
  const strict = limited(c, t);
  const from = { x: t.x, y: t.y };
  let path = stepsTo(t, x, y);
  const living = c.tokens.filter((o) => o.id !== t.id && o.onMap && !o.prop && o.kind !== 'object' && o.hp > 0);
  if (strict) {
    if (c.combat.turnTokenId !== t.id) return d.fail(`No es el turno de ${t.name}`);
    if (!speedOf(c, t)) return d.fail(`${t.name} no puede moverse${t.conditions.length ? ` (${t.conditions.join(', ').toLowerCase()})` : ''}`);
    const cost = pathCost(c, t, x, y);
    const plain = path.length * c.map.feetPerCell * moveFactor(t);
    const left = movementLeft(c, t);
    if (cost > left) return d.fail(`${t.name} no llega: son ${cost} pies${moveFactor(t) > 1 ? ' arrastrándose' : ''}${cost > plain ? ' con terreno difícil' : ''} y le quedan ${left}`);
    const busy = living.find((o) => d.canSee(o) && x < o.x + o.size && o.x < x + t.size && y < o.y + o.size && o.y < y + t.size);
    if (busy) return d.fail(`Esa casilla la ocupa ${busy.name}`);
  }
  let reacted = false;
  if (strict) {
    // Ataques de oportunidad: justo antes de salir del alcance de cada enemigo
    const spots = [from, ...path];
    const asked = new Set<string>();
    for (let i = 0; i < path.length; i++) {
      for (const o of living) {
        if (asked.has(o.id) || o.hidden || o.hp <= 0 || sideOf(o) === sideOf(t) || !ready(c, o) || !sees(c, o, t) || t.conditions.includes('Invisible')) continue;
        const reach = Math.max(0, ...meleeOf(c, o).map((a) => a.reach));
        const at = (p: { x: number; y: number }) => distanceFeet(o, { ...p, size: t.size }, c.map.feetPerCell);
        if (!reach || at(spots[i]) > reach || at(spots[i + 1]) <= reach) continue;
        const sentinel = hasFeature(c, o, 'centinela');
        if (t.turn?.disengaged && !sentinel) continue;
        asked.add(o.id);
        Object.assign(t, spots[i]);
        const hit = offerSwing(c, o, t, { key: 'oportunidad', title: 'Ataque de oportunidad', text: `${t.name} se aleja de ${o.name}${t.turn?.disengaged ? ' (se retiró, pero eres Centinela)' : ' sin retirarse'}.` }, d);
        if (hit === null) continue;
        reacted = true;
        if (hit && sentinel) d.say({ text: `${o.name} es Centinela: ${t.name} no puede seguir moviéndose.` }, t.hidden || o.hidden);
        if (t.hp <= 0 || !speedOf(c, t) || (hit && sentinel)) {
          path = path.slice(0, i);
          if (hit && sentinel) t.turn = { ...turnOf(t), moved: turnOf(t).moved + 999 };
        }
      }
      if (i >= path.length) break;
    }
    Object.assign(t, from);
  }
  const trap = trapPath(c, t, path, d);
  path = trap.path;
  const end = path[path.length - 1];
  if (!end) return void (t.turn && delete t.turn.undo);
  const cost = pathCost(c, t, end.x, end.y);
  const hurt = crossZones(c, t, path, d);
  if (!strict) return trap.fire?.();
  const turn = { ...freshTurn(), ...t.turn };
  turn.undo ??= { ...from, moved: turn.moved };
  if (reacted || hurt || trap.found || trap.fire) delete turn.undo;
  turn.moved += cost;
  t.turn = turn;
  trap.fire?.();
}
