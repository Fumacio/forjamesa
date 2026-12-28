// Lo que se hace en un turno: ataques, acciones básicas y rasgos. Aquí se gasta la acción, la adicional o la
// reacción, se comprueba el alcance y se aplican los efectos.
import type { Action, Campaign, Character, ChatMessage, RollMode, RollResult, SpellFx, Token } from '../shared/types.ts';
import { critDamage, formatMod, type Rng } from '../shared/dice.ts';
import { ABILITY_LABEL, abilityMod, skillBonus } from '../shared/rules.ts';
import { norm } from '../shared/classes.ts';
import { featuresOf, resourcesOf } from '../shared/features.ts';
import {
  attackEdge, attacksOf, attacksPerAction, BASIC_ACTIONS, characterOf, COST_LABEL, distanceFeet, freshTurn, limited, monsterOf, moveFactor, movementLeft,
  speedOf, turnOf, whyNot, whyNotAttack, type Cost,
} from '../shared/turns.ts';
import { addCondition, rollSave } from './spells.ts';
import { pop } from './pops.ts';
import { inSight, pathBlocked } from '../shared/vision.ts';

export interface TurnDeps {
  rng: Rng;
  canControl: (t: Token) => boolean;
  canSee: (t: Token) => boolean;
  walls?: boolean; // las paredes le cortan el paso
  roll: (expression: string, label: string, whisper: boolean, applied?: boolean) => RollResult;
  say: (msg: Pick<ChatMessage, 'text' | 'fx'>, whisper: boolean) => void;
  damage: (t: Token, amount: number) => void;
  fail: (msg: string) => never;
}

/** Estado del turno listo para modificar. Cualquier cosa que no sea moverse impide deshacer el movimiento. */
function touch(t: Token) {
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

/** Como `spend`, pero un ataque consume antes los golpes pendientes. Devuelve cuántos quedan. */
function spendAttack(c: Campaign, t: Token, cost: Cost, fail: (msg: string) => never): number {
  const why = whyNotAttack(c, t, cost);
  if (why) fail(why);
  if (!limited(c, t)) return 0;
  const key = cost === 'accion' ? 'attacks' : cost === 'adicional' ? 'bonusAttacks' : null;
  if (key && turnOf(t)[key] > 0) touch(t)[key] -= 1;
  else {
    spend(c, t, cost, fail);
    if (key === 'attacks') t.turn!.attacks = attacksPerAction(characterOf(c, t), monsterOf(c, t)) - 1;
  }
  if (cost === 'accion') t.turn!.attacked = true;
  return key ? t.turn![key] : 0;
}

/** Combina lo elegido en la barra con lo que imponen los estados. */
export function rollExpr(mode: RollMode | undefined, adv: boolean, dis: boolean) {
  const a = adv || mode === 'ventaja';
  const b = dis || mode === 'desventaja';
  return a === b ? '1d20' : a ? '2d20kh1' : '2d20kl1';
}

function dropAfterAttack(t: Token) {
  const gone = ['Escondido', 'Invisible', 'Santuario', 'Ayudado'];
  t.conditions = t.conditions.filter((x) => !gone.includes(x));
  if (t.condRounds) for (const g of gone) delete t.condRounds[g];
}

const center = (t: Token) => ({ x: t.x + t.size / 2, y: t.y + t.size / 2, size: t.size });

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

export function attack(c: Campaign, t: Token, action: Extract<Action, { type: 'turn/attack' }>, d: TurnDeps) {
  const a = attacksOf(c, t).find((x) => x.id === action.attack);
  if (!a) return d.fail('Ese ataque no existe');
  const as: Cost = ['accion', 'adicional', 'reaccion'].includes(action.as) ? action.as : 'accion';
  const b = pickTarget(c, t, action.targetId, d);
  if (b) inReach(c, t, b, a.max, a.name, d);
  const left = spendAttack(c, t, as, d.fail);
  const whisper = !!action.whisper || t.hidden || !!b?.hidden;

  const edge = b ? attackEdge(c, t, b, a.reach) : { adv: t.conditions.includes('Ayudado') ? ['ayudado'] : [], dis: [], autoCrit: false };
  const expr = rollExpr(action.mode, edge.adv.length > 0, edge.dis.length > 0);
  const why = [edge.adv.length && `ventaja: ${edge.adv.join(', ')}`, edge.dis.length && `desventaja: ${edge.dis.join(', ')}`].filter(Boolean).join(' · ');
  const fx: SpellFx | undefined =
    b && a.reach > 10 && t.onMap && b.onMap ? { name: a.name, by: t.name, kind: 'proyectil', color: '#e6d3a8', from: center(t), to: [center(b)], radius: 0 } : undefined;
  const pending = left ? `, ${left === 1 ? 'queda 1 golpe' : `quedan ${left} golpes`}` : '';
  d.say({ text: `⚔ ${t.name} ataca${b ? ` a ${b.name}` : ''} con ${a.name} (${COST_LABEL[as].toLowerCase()}${pending})${why ? ` — ${why}` : ''}.`, fx }, whisper);

  const r = d.roll(expr + formatMod(a.toHit), `${t.name}: ${a.name} — ataque`, whisper);
  const ch = characterOf(c, t);
  const feats = ch ? featuresOf(ch).map((f) => f.name) : [];
  const critFrom = feats.includes('Crítico superior') ? 18 : feats.includes('Crítico mejorado') ? 19 : 20;
  const natural = r.crit === 'hit' || (r.crit !== 'miss' && r.total - a.toHit >= critFrom);
  const hit = natural || (r.crit !== 'miss' && (!b || r.total >= b.ac));
  dropAfterAttack(t);
  if (!hit) {
    if (b) {
      pop(b, 'falla', 'Falla', whisper);
      d.say({ text: `${b.name}: falla (${r.total})` }, whisper);
    }
    return;
  }
  if (!a.damage) return;
  const crit = natural || edge.autoCrit;
  const rage = ch && t.conditions.includes('Furia') && a.reach <= 10 ? (ch.level >= 16 ? 4 : ch.level >= 9 ? 3 : 2) : 0;
  const dice = a.damage + (rage ? `+${rage}` : '');
  const applies = !!b && d.canControl(b);
  const n = Math.max(0, d.roll(crit ? critDamage(dice) : dice, `${t.name}: ${a.name} — ${a.damageType || 'daño'}${crit ? ' (crítico)' : ''}`, whisper, applies).total);
  if (b) {
    if (crit) pop(b, 'critico', '¡Crítico!', whisper);
    if (applies) d.damage(b, n);
    d.say({ text: `${b.name}: ${crit ? '¡crítico!' : `impacta (${r.total})`}, ${n} de ${a.damageType || 'daño'}${b.hp === 0 ? ' y cae' : ''}${applies ? '' : ' (lo aplica el DM)'}` }, whisper);
  }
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
    t.conditions = t.conditions.filter((x) => x !== 'Derribado');
    if (t.condRounds) delete t.condRounds['Derribado'];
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

  if (id.startsWith('m:')) {
    const a = monsterOf(c, t)?.actions.find((x) => x.name === id.slice(2));
    if (!a) return d.fail('Esa acción no existe');
    // Las legendarias se usan al final del turno de otra criatura: no gastan la acción
    if (!/\(legendaria/i.test(a.name)) spend(c, t, /reacci[oó]n/i.test(a.name) ? 'reaccion' : 'accion', d.fail);
    d.say({ text: `✦ ${t.name} usa ${a.name}.` }, whisper);
    if (a.damage) d.roll(a.damage, `${t.name}: ${a.name}`, whisper);
    return;
  }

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

  spend(c, t, 'accion', d.fail);
  if (target) addCondition(target, 'Ayudado');
  const extra = grantBasic(c, t, id, d, whisper);
  d.say({ text: `${t.name}: ${def.name}${target ? ` a ${target.name}` : ''}${extra ? ` — ${extra}` : ''}.` }, whisper);
}

export function useFeature(c: Campaign, ch: Character, action: Extract<Action, { type: 'feature/use' }>, d: TurnDeps) {
  const f = featuresOf(ch).find((x) => x.id === norm(String(action.feature)));
  if (!f) return d.fail('Ese personaje no tiene ese rasgo');
  if (!f.cost) return d.fail(`${f.name} es un rasgo pasivo`);
  const me = c.tokens.find((t) => t.kind === 'pc' && t.refId === ch.id);
  const e = f.effect;
  const strict = !!me && limited(c, me);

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
      const s = rollSave(c, t, e.ability, dc, d.rng);
      const n = s.ok === deadly ? dmg : s.ok && e.half ? Math.floor(dmg / 2) : 0;
      if (n && d.canControl(t)) d.damage(t, n);
      if (!s.ok && e.condition && d.canControl(t)) addCondition(t, e.condition, e.rounds);
      lines.push(`${t.name}: ${ABILITY_LABEL[e.ability]} CD ${dc}, ${[s.text, n > 0 && `${n} de daño`, !s.ok && e.condition?.toLowerCase(), !s.ok && e.fail].filter(Boolean).join(', ')}`);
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

/** Mueve una ficha respetando turno, velocidad y casillas ocupadas. */
export function moveToken(c: Campaign, t: Token, x: number, y: number, d: Pick<TurnDeps, 'fail' | 'say' | 'canSee' | 'walls'>) {
  if (d.walls && t.onMap && pathBlocked(c.map, t, x, y)) return d.fail('Hay una pared en el camino: rodéala en varios pasos');
  if (limited(c, t) && t.onMap) {
    if (c.combat.turnTokenId !== t.id) return d.fail(`No es el turno de ${t.name}`);
    const cells = Math.max(Math.abs(x - t.x), Math.abs(y - t.y));
    if (!cells) return;
    if (!speedOf(c, t)) return d.fail(`${t.name} no puede moverse${t.conditions.length ? ` (${t.conditions.join(', ').toLowerCase()})` : ''}`);
    const cost = cells * c.map.feetPerCell * moveFactor(t);
    const left = movementLeft(c, t);
    if (cost > left) return d.fail(`${t.name} no llega: son ${cost} pies${moveFactor(t) > 1 ? ' arrastrándose' : ''} y le quedan ${left}`);
    const living = c.tokens.filter((o) => o.id !== t.id && o.onMap && !o.prop && o.kind !== 'object' && o.hp > 0);
    const busy = living.find((o) => d.canSee(o) && x < o.x + o.size && o.x < x + t.size && y < o.y + o.size && o.y < y + t.size);
    if (busy) return d.fail(`Esa casilla la ocupa ${busy.name}`);
    const turn = { ...freshTurn(), ...t.turn };
    // Ataques de oportunidad: enemigos que lo tenían al alcance y lo pierden
    if (!turn.disengaged) {
      const after = { x, y, size: t.size };
      const threat = living.filter((o) => {
        if (o.hidden || (o.kind === 'monster') === (t.kind === 'monster') || whyNot(c, o, 'reaccion')) return false;
        const reach = Math.max(5, ...attacksOf(c, o).filter((a) => a.reach <= 15).map((a) => a.reach));
        return distanceFeet(o, t, c.map.feetPerCell) <= reach && distanceFeet(o, after, c.map.feetPerCell) > reach;
      });
      if (threat.length) d.say({ text: `⚠ ${t.name} se aleja sin retirarse: ataque de oportunidad de ${threat.map((o) => o.name).join(', ')} (reacción).` }, t.hidden);
    }
    turn.undo ??= { x: t.x, y: t.y, moved: turn.moved };
    turn.moved += cost;
    t.turn = turn;
  }
  t.x = x;
  t.y = y;
}
