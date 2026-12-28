// Lanzamiento de conjuros: gasta el espacio, da lugar al contrahechizo, tira y deja activo lo que dura.
import type { Action, ActiveEffect, Campaign, Character, RollMode, SpellFx, Token } from '../shared/types.ts';
import { critDamage, formatMod } from '../shared/dice.ts';
import { ABILITY_LABEL } from '../shared/rules.ts';
import { maxTargets, PROMPTED, spellAttack, spellDc, spellDice, spellMod, spellOf, SPELL_BY_ID, type Spell } from '../shared/spells.ts';
import { acOf, attackEdge, distanceFeet, isFoe, limited, sideOf, turnOf, whyNot, type Cost } from '../shared/turns.ts';
import { featuresOf } from '../shared/features.ts';
import { areaCells, areaOf, tokensIn } from '../shared/areas.ts';
import { casterOf } from '../shared/casters.ts';
import { affectedBy, inZone, ruleOf, silenced } from '../shared/zones.ts';
import { inSight } from '../shared/vision.ts';
import { pop } from './pops.ts';
import { addCondition, center, dropCondition, harm, immuneTo, notes, reactionSlot, rollSave, saveOrHarm, spend, useSlot, type TurnDeps } from './combat.ts';
import { endEffect, mark, newEffect } from './effects.ts';
import { afterHit, guard, rollExpr } from './turns.ts';

/** Un rival a 60 pies puede interrumpir el conjuro. */
function countered(c: Campaign, caster: Token, spell: Spell, slot: number, d: TurnDeps): boolean {
  if (!spell.level) return false;
  for (const o of c.tokens) {
    if (o === caster || !o.onMap || o.prop || sideOf(o) === sideOf(caster) || !limited(c, o) || whyNot(c, o, 'reaccion') || silenced(c, o)) continue;
    if (distanceFeet(o, caster, c.map.feetPerCell) > 60 || o.conditions.includes('Cegado') || caster.hidden || caster.conditions.includes('Invisible') || !inSight(c.map, o, caster)) continue;
    const low = reactionSlot(c, o, 'contrahechizo');
    if (low === null) continue;
    const ch = casterOf(c, o)!;
    const sure = slot > Math.max(3, low) ? reactionSlot(c, o, 'contrahechizo', slot) : null;
    const line = (n: number) => (Math.max(3, n) >= slot ? 'Lo corta seguro' : `Prueba: 1d20${formatMod(spellMod(ch))} contra CD ${10 + slot}`);
    const pick = d.ask({
      t: o, key: 'contrahechizo', title: `${caster.name} lanza ${spell.name}`, text: `Conjuro de nivel ${slot}. ¿Lo interrumpes?`,
      options: [low, ...(sure !== null && sure !== low ? [sure] : [])].map((n) => ({ id: String(n), name: `Contrahechizo${n ? ` con nivel ${n}` : ''}`, text: line(n) })),
    });
    if (!pick) continue;
    const used = Number(pick);
    spend(c, o, 'reaccion', d.fail);
    useSlot(ch, o, 'contrahechizo', used);
    const fx: SpellFx = { name: 'Contrahechizo', by: o.name, kind: 'proyectil', type: 'fuerza', color: SPELL_BY_ID.get('contrahechizo')!.color, from: center(o), to: [center(caster)], radius: 0 };
    let ok = Math.max(3, used) >= slot;
    d.say({ text: `🚫 ${o.name} reacciona con Contrahechizo${used ? ` (nv. ${used})` : ''}.`, fx }, o.hidden);
    if (!ok) ok = d.as(o).roll(`1d20${formatMod(spellMod(ch))}`, `${o.name}: Contrahechizo contra CD ${10 + slot}`, o.hidden).total >= 10 + slot;
    d.say({ text: ok ? `${spell.name} de ${caster.name} se deshace sin efecto.` : `${spell.name} de ${caster.name} sigue adelante.` }, o.hidden);
    if (ok) return true;
  }
  return false;
}

export function castSpell(c: Campaign, ch: Character, action: Omit<Extract<Action, { type: 'spell/cast' }>, 'type'>, d: TurnDeps, o: { caster?: Token; prompted?: boolean } = {}) {
  const own = ch.spells?.find((s) => s.id === action.spellId);
  const spell = own && spellOf(own);
  if (!spell) return d.fail('Ese personaje no tiene ese conjuro');
  if (spell.level > 0 && own.prepared === false && !own.always) return d.fail(`${spell.name} no está preparado`);
  const innate = ch.daily?.[own.id] !== undefined;
  const slot = spell.level === 0 ? 0 : innate ? spell.level : Math.round(Number(action.slot) || spell.level);
  if (spell.level > 0 && (slot < spell.level || slot > 9)) return d.fail('Ese espacio es demasiado bajo');

  const caster = o.caster ?? c.tokens.find((t) => t.kind === 'pc' && t.refId === ch.id);
  const strict = !!caster && limited(c, caster);
  if (strict && !o.prompted && PROMPTED.includes(spell.id)) return d.fail(`${spell.name} es una reacción: la mesa te la ofrece sola cuando la puedes usar`);
  const ids = [...new Set(Array.isArray(action.targets) ? action.targets : [])];
  let targets = spell.target === 'self' ? (caster ? [caster] : []) : c.tokens.filter((t) => ids.includes(t.id) && !t.prop && !t.conditions.includes('Desterrado'));
  targets = targets.filter((t) => !t.hidden || d.canControl(t));
  const max = maxTargets(spell, slot);
  // Conjuro de área colocado en el mapa: solo alcanza a quien esté dentro
  const area = areaOf(spell);
  const aura = !!spell.zone?.follow && !!caster;
  const spot = aura ? center(caster) : area && action.at && Number.isFinite(action.at.x) && Number.isFinite(action.at.y) ? { x: Number(action.at.x), y: Number(action.at.y) } : null;
  const cells = area && spot ? areaCells(area, area.from === 'yo' || area.shape === 'muro' ? (caster ?? null) : null, spot, c.map) : undefined;
  // En las auras, los elegidos son quienes cambian de bando respecto de lo normal
  const chosen = targets;
  if (cells) targets = tokensIn(cells, targets);
  if (!aura && !spell.zone && targets.length > max) return d.fail(`${spell.name} alcanza a ${max} ${max === 1 ? 'objetivo' : 'objetivos'} como máximo`);
  if ((spell.teleport || spell.summon) && !spot && caster?.onMap) return d.fail(`Elige en el mapa dónde aparece${spell.summon ? ' lo que invocas' : 's'}`);

  // Alcance, acción que cuesta y regla del conjuro como acción adicional
  const cost: Cost = spell.time === 'Adicional' ? 'adicional' : spell.time === 'Reacción' ? 'reaccion' : 'accion';
  if (strict) {
    const busy = whyNot(c, caster, cost);
    if (busy) return d.fail(busy);
    if (spell.time === '1 minuto') return d.fail(`${spell.name} tarda 1 minuto: no da tiempo en combate`);
    const quiet = silenced(c, caster);
    if (quiet) return d.fail(`${caster.name} está dentro de ${quiet.name}: no puede pronunciar el conjuro`);
    if (spot && !aura && area!.from === 'punto') {
      const cell = { x: Math.floor(spot.x), y: Math.floor(spot.y), size: 1 };
      const dist = distanceFeet(caster, cell, c.map.feetPerCell);
      if (dist > spell.range) return d.fail(`Ese punto está a ${dist} pies y ${spell.name} llega a ${spell.range}`);
      if (spell.teleport && !spell.unseen && !inSight(c.map, caster, cell)) return d.fail('Tienes que ver el lugar al que vas');
    } else if (spell.target !== 'self' && !spot)
      for (const t of targets) {
        const dist = distanceFeet(caster, t, c.map.feetPerCell);
        const max = spell.range + (spell.radius && spell.range > spell.radius ? spell.radius : 0);
        if (t !== caster && dist > max) return d.fail(`${t.name} está a ${dist} pies y ${spell.name} llega a ${max}`);
        if (t !== caster && !inSight(c.map, caster, t)) return d.fail(`Hay una pared entre ${caster.name} y ${t.name}`);
      }
    const turn = turnOf(caster);
    if (cost === 'accion' && spell.level > 0 && turn.bonusSpell) return d.fail('Ya lanzó un conjuro como acción adicional: con la acción solo puede lanzar trucos');
    if (cost === 'adicional' && turn.leveledSpell) return d.fail('Ya lanzó un conjuro de nivel con su acción este turno');
    if (cost === 'accion' && turn.action && turn.haste && turn.extraActions === 1) return d.fail('La acción de Acelerar no sirve para lanzar conjuros');
  }
  if (spell.teleport && spot) {
    const [x, y] = [Math.floor(spot.x), Math.floor(spot.y)];
    if (caster && c.tokens.some((t) => t !== caster && t.onMap && !t.prop && t.hp > 0 && x < t.x + t.size && t.x < x + caster.size && y < t.y + t.size && t.y < y + caster.size)) return d.fail('Ese lugar está ocupado');
  }
  if (innate ? !ch.daily![own.id] : spell.level > 0 && (ch.slotsUsed?.[slot - 1] ?? 0) >= (ch.slots?.[slot - 1] ?? 0))
    return d.fail(innate ? `${ch.name} ya no puede lanzar ${spell.name} hoy` : `No quedan espacios de nivel ${slot}`);
  if (strict) {
    spend(c, caster, cost, d.fail);
    if (cost === 'adicional') caster.turn!.bonusSpell = true;
    else if (cost === 'accion' && spell.level > 0) caster.turn!.leveledSpell = true;
  }
  if (spell.level > 0 || innate) useSlot(ch, caster, own.id, slot);

  const whisper = !!action.whisper || targets.some((t) => t.hidden) || !!caster?.hidden;
  const dc = spellDc(ch);
  const fx: SpellFx | undefined =
    caster || targets.length || spot
      ? {
          name: spell.name, by: ch.name, kind: spell.fx, type: spell.damageType, color: spell.color,
          from: caster ? center(caster) : null, to: spot && area!.from === 'punto' ? [{ ...spot, size: 1 }] : (targets.length ? targets : caster ? [caster] : []).map(center), cells,
          radius: spell.radius ? spell.radius / c.map.feetPerCell : 0,
        }
      : undefined;
  const extra = [
    spell.level > 0 ? `nv. ${slot}` : 'truco',
    spell.save ? `${ABILITY_LABEL[spell.save]} CD ${dc}` : '',
    spell.concentration ? 'concentración' : '',
  ].filter(Boolean);
  const cast = `✨ ${ch.name} lanza ${spell.name} (${extra.join(' · ')}).`;
  if (strict && !o.prompted && countered(c, caster, spell, slot, d)) return d.say({ text: `${cast} Pero lo interrumpen.` }, whisper);
  d.say({ text: cast, fx }, whisper);
  if (caster && (spell.attack || spell.save || spell.level > 0)) reveal(c, caster, spell);

  // Solo una concentración a la vez
  if (spell.concentration && caster) {
    for (const e of [...(c.effects ?? [])]) if (e.conc && e.caster === caster.id) endEffect(c, e);
    if (caster.conditions.includes('Concentración')) d.say({ text: `${ch.name} deja de concentrarse en su conjuro anterior.` }, whisper);
    addCondition(caster, 'Concentración');
  }

  const dice = spellDice(spell, slot, ch);
  let effect: ActiveEffect | undefined;
  if (caster && (spell.concentration || spell.zone || spell.use || spell.summon || spell.again || spell.thorns || ['imagen-multiple', 'santuario'].includes(spell.id))) {
    for (const e of [...(c.effects ?? [])]) if (e.caster === caster.id && e.spell === spell.id && !spell.summon) endEffect(c, e);
    effect = newEffect(spell, caster, { level: slot, atk: spellAttack(ch), dc, dice, own: !SPELL_BY_ID.has(spell.id) });
    if (spell.id === 'imagen-multiple') effect.n = 3;
    if (spell.zone && cells) {
      const base = (t: Token) => affectedBy(c.tokens, { ...effect!, zone: { cells, at: spot!, r: 0, safe: [], also: [], hit: [] } }, t);
      effect.zone = {
        cells, at: { x: spot!.x, y: spot!.y }, r: (area!.feet / c.map.feetPerCell) * (area!.shape === 'circulo' ? 1 : 0.5) + (aura ? caster.size / 2 : 0), follow: aura || undefined, hit: [],
        // Aura: se marca a mano a quién dejar fuera o incluir. Zona: afecta a todos los que entren
        safe: aura ? [caster.id, ...chosen.filter((t) => base(t)).map((t) => t.id)] : [], also: aura ? chosen.filter((t) => t !== caster && !base(t)).map((t) => t.id) : [],
      };
    }
    c.effects = [...(c.effects ?? []), effect];
  }

  if (spell.teleport && spot && caster) {
    Object.assign(caster, { x: Math.floor(spot.x), y: Math.floor(spot.y) });
    if (caster.turn) delete caster.turn.undo;
    return d.say({ text: `${caster.name} reaparece en otro lugar.` }, whisper);
  }
  if (spell.summon && spot && caster && effect) return summon(c, spell, effect, caster, Number(action.pick) || 0, slot, spot, d, whisper);
  if (effect?.zone && !spell.zone!.on.includes('lanzar')) {
    // La zona queda en el mapa y hace lo suyo cuando alguien entra o le toca el turno dentro
    const inside = tokensIn(effect.zone.cells, c.tokens.filter((t) => t.onMap && !t.prop && affectedBy(c.tokens, effect!, t) && d.canSee(t)));
    if (spell.zone!.on.length) d.say({ text: `${spell.name} queda activo${inside.length ? `: ${inside.map((t) => t.name).join(', ')} ${inside.length === 1 ? 'está' : 'están'} dentro` : ''}.` }, whisper);
    return;
  }
  if (effect?.zone) targets = tokensIn(effect.zone.cells, c.tokens.filter((t) => t.onMap && !t.prop && t.kind !== 'object' && (d.canSee(t) || d.canControl(t))));
  if (effect?.zone && !(spell.save || dice)) return;
  resolveSpell(c, { spell, ch, caster, slot, dice, targets, whisper, mode: action.mode, effect, cells }, d);
  if (effect?.zone) effect.zone.hit = targets.map((t) => t.id);
  // Todos resistieron: no queda nada que mantener
  else if (effect && spell.condition && !effect.marks && !spell.use && targets.length && !c.combat.manual && targets.every(d.canControl)) endEffect(c, effect);
}

/** Lanzar un conjuro delata: se pierde el escondite y la invisibilidad común. */
function reveal(c: Campaign, t: Token, spell: Spell) {
  const kept = c.effects?.some((e) => e.spell === 'invisibilidad-mejorada' && e.marks?.some(([id]) => id === t.id));
  dropCondition(t, 'Escondido', ...(kept ? [] : ['Invisible']), ...(spell.attack || (spell.save && spell.damage) ? ['Santuario'] : []));
}

function summon(c: Campaign, spell: Spell, e: ActiveEffect, caster: Token, pick: number, slot: number, at: { x: number; y: number }, d: TurnDeps, whisper: boolean) {
  const o = spell.summon![pick] ?? spell.summon![0];
  const times = spell.id === 'animar-a-los-muertos' ? 1 + 2 * (slot - spell.level) : ['invocar-animales', 'invocar-seres-del-bosque'].includes(spell.id) ? 1 + Math.floor((slot - spell.level) / 2) : 1;
  const made = d.spawn(o.monster, Math.min(24, o.n * times), { x: Math.floor(at.x), y: Math.floor(at.y) }, caster, !!spell.calm);
  e.summons = made.map((t) => t.id);
  const start = c.combat.active && made[0]?.inCombat ? ` Iniciativa ${made[0].initiative}.` : '';
  const fx: SpellFx = { name: spell.name, by: caster.name, kind: 'aura', type: 'invocar', color: spell.color, from: null, to: made.map(center), radius: 0 };
  d.say({ text: `${made.map((t) => t.name).join(', ')} ${made.length === 1 ? 'acude' : 'acuden'} a la llamada de ${caster.name}.${start}`, fx }, whisper);
}

export interface SpellCase {
  spell: Spell;
  ch: Character;
  caster?: Token;
  slot: number;
  dice: string;
  targets: Token[];
  whisper: boolean;
  mode?: RollMode;
  effect?: ActiveEffect;
  cells?: [number, number][];
  again?: boolean; // un uso posterior del mismo conjuro
}

/** Lo que hace el conjuro sobre sus objetivos: ataque, salvaciones, daño, curación y estados. */
export function resolveSpell(c: Campaign, s: SpellCase, d: TurnDeps) {
  const { spell, ch, caster, slot, targets, whisper, effect } = s;
  let { dice } = s;
  const feat = (id: string) => !ch.fixed && featuresOf(ch).some((f) => f.id === id);
  const label = `${ch.name}: ${spell.name}`;
  const lines: string[] = [];
  const type = spell.damageType ?? '';
  const hurt = (t: Token, n: number, asked = false) => {
    const h = harm(c, t, n, type, d, { magic: true, by: caster, name: spell.name, asked });
    return `${h.n} de ${type || 'daño'}${h.note ? ` (${h.note})` : ''}`;
  };
  const heal = (t: Token, n: number) => {
    if (n && d.canControl(t)) d.damage(t, -n);
  };
  const immune = (t: Token) => !!spell.condition && immuneTo(c, t, spell.condition);
  const affect = (t: Token) => {
    if (!immune(t)) mark(effect, spell, t, d);
    if (spell.noReact && limited(c, t) && d.canControl(t)) t.turn = { ...turnOf(t), reaction: true };
  };
  const finish = () => {
    if (lines.length) d.say({ text: lines.join(' · ') }, whisper);
  };

  // Castigos: la carga queda en el arma hasta el próximo golpe
  if (spell.smite) {
    for (const t of targets) affect(t);
    lines.push(`El próximo golpe de ${ch.name} descarga ${spell.name}${dice ? ` (${dice} de ${type})` : ''}`);
    return finish();
  }
  if (spell.limit) {
    for (const t of targets) {
      if (t.hp > spell.limit) lines.push(`${t.name} tiene más de ${spell.limit} PG: no le afecta`);
      else if (spell.kills) {
        if (d.canControl(t)) d.damage(t, t.hp + t.tempHp);
        if (t.kind === 'pc' && t.hp === 0) t.deathSaves = { success: 0, fail: 3 };
        lines.push(t.hp > 0 ? `${t.name} se aferra a la vida` : `${t.name} muere al instante`);
      } else if (immune(t)) lines.push(`${t.name}: inmune`);
      else {
        affect(t);
        lines.push(`${t.name}: ${spell.condition!.toLowerCase()}`);
      }
    }
    return finish();
  }
  if (spell.hurtDie && targets[0] && targets[0].hp < targets[0].maxHp) dice = dice.replace(/d\d+/, spell.hurtDie);
  if (spell.id === 'descarga-sobrenatural' && feat('descarga agonica')) dice += `+${Number(/^\d+/.exec(dice)?.[0] ?? 1) * Math.max(0, spellMod(ch))}`;

  if (spell.special === 'disipar') {
    const t = targets[0];
    if (!t) return d.fail('Elige un objetivo');
    const on = (c.effects ?? []).filter((e) => ruleOf(e)?.level !== undefined && (e.marks?.some(([id]) => id === t.id) || (e.caster === t.id && e.conc) || (e.zone && inZone(e, t)) || e.summons?.includes(t.id)));
    if (!on.length) lines.push(`${t.name} no tiene conjuros activos`);
    for (const e of on) {
      const ok = e.level <= slot || d.roll(`1d20${formatMod(spellMod(ch))}`, `${label} contra ${e.name} (CD ${10 + e.level})`, whisper).total >= 10 + e.level;
      if (ok) endEffect(c, e);
      lines.push(`${e.name}: ${ok ? 'se disipa' : 'resiste'}`);
    }
    return finish();
  }
  if (spell.special === 'revivir' || spell.special === 'estabilizar') {
    for (const t of targets) {
      if (t.hp > 0) lines.push(`${t.name} no lo necesita`);
      else if (spell.special === 'revivir') {
        t.deathSaves = { success: 0, fail: 0 };
        heal(t, 1);
        lines.push(`${t.name} vuelve a la vida con 1 PG`);
      } else {
        t.deathSaves = { success: 3, fail: 0 };
        lines.push(`${t.name} queda estable`);
      }
    }
    return finish();
  }
  if (spell.cures) {
    for (const t of targets) {
      const had = spell.cures.filter((x) => t.conditions.includes(x));
      if (had.length && d.canControl(t)) dropCondition(t, had[0]);
      lines.push(had.length ? `${t.name} ya no está ${had[0].toLowerCase()}` : `${t.name} no tenía nada que curar`);
    }
    return finish();
  }
  if (spell.pool) {
    const m = /^(\d+)(d\d+)$/.exec(spell.pool)!;
    let left = d.roll(`${Number(m[1]) + 2 * (slot - spell.level)}${m[2]}`, `${label} — PG que alcanza`, whisper).total;
    for (const t of [...targets].filter((x) => x.hp > 0 && x !== caster).sort((a, b) => a.hp - b.hp)) {
      if (t.hp > left || immune(t) || t.conditions.includes('Inconsciente')) continue;
      left -= t.hp;
      affect(t);
      lines.push(`${t.name} se duerme`);
    }
    if (!lines.length) lines.push('Nadie se duerme');
    return finish();
  }

  if (s.again && spell.use?.sure && targets[0]) {
    const t = targets[0];
    const dmg = d.roll(dice, `${label} — ${type}`, whisper, d.canControl(t)).total;
    lines.push(`${t.name}: ${hurt(t, dmg)}`);
    if (caster) afterHit(c, caster, t, dmg, false, d);
  } else if (spell.attack) {
    const bonus = formatMod(spellAttack(ch));
    const t = targets[0];
    const edge = caster && t ? attackEdge(c, caster, t, spell.range) : { adv: [], dis: [], autoCrit: false };
    const mod = caster ? blessing(caster) : '';
    const r = d.roll(rollExpr(s.mode, edge.adv.length > 0, edge.dis.length > 0) + bonus + mod, `${label} — ataque`, whisper);
    let total = r.total;
    let hit = r.crit === 'hit' || (r.crit !== 'miss' && (!t || total >= acOf(c, t)));
    let def = { ac: 0, half: false, less: 0 };
    if (t && caster && hit) {
      const g = guard(c, caster, t, { total, natural: r.crit === 'hit', melee: spell.range <= 5, weapon: false, type, name: spell.name }, d);
      ({ total, hit, def } = g);
      if (g.note) lines.push(g.note);
    }
    if (caster && t && isFoe(t) !== isFoe(caster)) dropCondition(caster, 'Ayudado');
    if (hit) {
      const crit = r.crit === 'hit' || edge.autoCrit;
      const extra = caster && t ? hexDice(c, caster, t, false) : '';
      let dmg = !dice ? 0 : d.roll((crit ? critDamage(dice) : dice) + (extra ? `+${crit ? critDamage(extra) : extra}` : ''), `${label} — ${type}`, whisper, !!t && d.canControl(t)).total;
      dmg = Math.max(0, Math.floor(dmg / (def.half ? 2 : 1)) - def.less);
      if (t) {
        if (crit) pop(t, 'critico', '¡Crítico!', whisper);
        const said = dmg ? hurt(t, dmg, true) : '';
        const saved = spell.hitSave && t.hp > 0 ? rollSave(c, t, spell.hitSave, spellDc(ch), d.rng, { magic: true, d, why: spell.name, against: spell.condition }) : null;
        if (!saved?.ok) affect(t);
        if (spell.drain && caster) heal(caster, Math.floor(dmg / 2));
        lines.push(`${t.name}: impacta (${total}), ${notes(said, saved && `salvación ${saved.text}`, !saved?.ok && !immune(t) && spell.condition?.toLowerCase(), spell.fail, spell.drain && `${ch.name} recupera ${Math.floor(dmg / 2)} PG`)}`);
        if (caster) afterHit(c, caster, t, dmg, spell.range <= 5, d);
      }
    } else if (t) {
      pop(t, 'falla', 'Falla', whisper);
      lines.push(`${t.name}: falla (${total})`);
    }
    // El arma espiritual queda flotando junto a su objetivo
    if (effect && t && spell.id === 'arma-espiritual') effect.zone = { cells: [[Math.max(0, t.x - 1), t.y]], at: { x: Math.max(0, t.x - 1) + 0.5, y: t.y + 0.5 }, r: 0.5, safe: [], also: [], hit: [] };
  } else if (spell.darts) {
    // Dardos repartidos lo más parejo posible entre los objetivos
    const total = spell.darts + slot - spell.level;
    const list = targets.length ? targets : [null];
    list.forEach((t, i) => {
      const n = Math.floor(total / list.length) + (i < total % list.length ? 1 : 0);
      if (t && shieldsDarts(c, t, n, ch.name, d)) return void lines.push(`${t.name}: el escudo para los dardos`);
      const dmg = d.roll(`${n}d4+${n}`, `${label} — ${n} ${n === 1 ? 'dardo' : 'dardos'}${t ? ` a ${t.name}` : ''}`, whisper, !!t).total;
      if (t) {
        lines.push(`${t.name}: ${hurt(t, dmg)}`);
        if (caster) afterHit(c, caster, t, dmg, false, d);
      }
    });
  } else if (spell.temp) {
    const up = (spell.tempUp ?? 0) * Math.max(0, slot - spell.level);
    const n = (/d/.test(spell.temp) ? d.roll(spell.temp, `${label} — PG temporales`, whisper, true).total : Number(spell.temp)) + up;
    for (const t of targets) {
      if (d.canControl(t)) t.tempHp = Math.max(t.tempHp, n);
      affect(t);
      lines.push(`${t.name} gana ${n} PG temporales`);
    }
  } else if (spell.heal) {
    // Discípulo de la vida suma 2 + nivel; Curación suprema y Baliza de esperanza dan el máximo de los dados
    const plus = slot > 0 && feat('discipulo de la vida') ? 2 + slot : 0;
    const top = (x: string) => x.replace(/(\d+)d(\d+)/g, (_, a, b) => String(a * b)).match(/[+-]?\d+/g)!.reduce((a, b) => a + Number(b), 0);
    const flat = !/d/.test(dice) || feat('curacion suprema');
    const best = targets.length > 0 && targets.every((t) => t.conditions.includes('Esperanzado'));
    const rolled = flat || best ? top(dice) : d.roll(dice, `${label} — curación`, whisper, true).total;
    for (const t of targets) {
      const n = (t.conditions.includes('Esperanzado') ? top(dice) : rolled) + plus;
      const got = Math.min(n, Math.max(0, t.maxHp - t.hp));
      heal(t, n);
      if (spell.id === 'curar' && d.canControl(t)) dropCondition(t, 'Cegado', 'Ensordecido');
      lines.push(`${t.name} recupera ${n >= 999 ? got : n} PG`);
    }
    if (caster && slot > 0 && feat('sanador bendecido') && targets.some((t) => t !== caster)) {
      heal(caster, 2 + slot);
      lines.push(`${caster.name} recupera ${2 + slot} PG (sanador bendecido)`);
    }
  } else if (spell.aid) {
    const n = spell.aid * (1 + slot - spell.level);
    for (const t of targets) {
      if (d.canControl(t)) {
        t.maxHp += n;
        d.damage(t, -n);
      }
      lines.push(`${t.name}: +${n} PG máximos`);
    }
  } else {
    const dmg = dice ? d.roll(dice, `${label} — ${type}`, whisper, targets.length > 0).total : 0;
    // Esculpir conjuros: un hueco seguro para los aliados dentro del área
    const safe = new Set(s.cells && caster && dmg && spell.save && slot > 0 && !effect?.zone && feat('esculpir conjuros') ? targets.filter((t) => t !== caster && sideOf(t) === sideOf(caster)).slice(0, 1 + slot) : []);
    for (const t of targets) {
      if (safe.has(t)) {
        lines.push(`${t.name}: a salvo (esculpir conjuros)`);
        continue;
      }
      if (!spell.save) {
        const said = dmg ? hurt(t, dmg) : '';
        affect(t);
        if (said) lines.push(`${t.name}: ${said}`);
        continue;
      }
      if (spell.condition && !dmg && immune(t)) {
        lines.push(`${t.name}: inmune`);
        continue;
      }
      const r = saveOrHarm(c, t, { ability: spell.save, dc: effect?.dc ?? spellDc(ch), dmg, type, onSave: spell.level === 0 && dmg && feat('truco potente') ? 'mitad' : spell.onSave, name: `${spell.name} de ${ch.name}`, by: caster, magic: true, against: spell.condition }, d);
      if (r.failed) affect(t);
      if (r.failed && spell.id === 'orden-imperiosa' && limited(c, t) && d.canControl(t)) addCondition(t, 'Incapacitado', 1);
      lines.push(`${t.name}: ${notes(r.text, r.failed && spell.fail, r.failed && !immune(t) && spell.condition)}`);
      if (caster && r.n) afterHit(c, caster, t, r.n, false, d);
    }
    // «Calentar metal» queda sobre el mismo objetivo aunque no ponga estado
    if (effect && spell.use?.same && targets[0] && !effect.marks?.length) {
      addCondition(targets[0], 'Quemado');
      effect.marks = [[targets[0].id, 'Quemado']];
    }
  }
  if (s.cells && !targets.length && spell.save) lines.push('No alcanza a nadie');
  finish();
}

/** Bendecido y Perdición en una tirada de ataque. */
export const blessing = (t: Token) => (t.conditions.includes('Bendecido') ? '+1d4' : '') + (t.conditions.includes('Perdición') ? '-1d4' : '');

/** Maleficio y Marca del cazador: dado extra contra quien marcó esta ficha. */
export function hexDice(c: Campaign, a: Token, b: Token, weapon: boolean): string {
  const e = c.effects?.find((x) => x.caster === a.id && ruleOf(x)?.mark && x.marks?.some(([id]) => id === b.id) && (weapon || x.spell !== 'marca-del-cazador'));
  return e ? ruleOf(e)!.mark! : '';
}

function shieldsDarts(c: Campaign, t: Token, n: number, by: string, d: TurnDeps): boolean {
  if (t.conditions.includes('Escudo')) return true;
  if (!limited(c, t) || whyNot(c, t, 'reaccion')) return false;
  const slot = reactionSlot(c, t, 'escudo');
  if (slot === null) return false;
  if (!d.ask({ t, key: 'defensa', title: `${by} te lanza ${n} ${n === 1 ? 'dardo' : 'dardos'}`, text: 'Proyectil mágico no falla nunca.', options: [{ id: 'escudo', name: 'Escudo', text: `Los para todos${slot ? `. Gasta un espacio de nivel ${slot}` : ''}` }] })) return false;
  spend(c, t, 'reaccion', d.fail);
  useSlot(casterOf(c, t)!, t, 'escudo', slot);
  addCondition(t, 'Escudo', 1);
  return true;
}
