// Lanzamiento de conjuros: gasta el espacio, tira ataque, salvaciones y daño, y aplica el resultado.
import type { Action, Campaign, Character, ChatMessage, RollResult, SpellFx, Token } from '../shared/types.ts';
import { critDamage, formatMod, type Rng } from '../shared/dice.ts';
import { ABILITY_LABEL, abilityMod, proficiencyBonus } from '../shared/rules.ts';
import { SRD_MONSTERS } from '../shared/srd.ts';
import { maxTargets, spellAttack, spellDc, spellDice, spellOf } from '../shared/spells.ts';
import { attackEdge, distanceFeet, limited, turnOf, whyNot, type Cost } from '../shared/turns.ts';
import { areaCells, areaOf, tokensIn } from '../shared/areas.ts';
import { inSight } from '../shared/vision.ts';
import { pop } from './pops.ts';
import { rollExpr, spend } from './turns.ts';

interface Deps {
  rng: Rng;
  canControl: (t: Token) => boolean;
  roll: (expression: string, label: string, whisper: boolean) => RollResult;
  say: (msg: Pick<ChatMessage, 'text' | 'fx'>, whisper: boolean) => void;
  damage: (t: Token, amount: number) => void;
  fail: (msg: string) => never;
}

/** Salvación de una ficha: bonificador, estados que la afectan y resultado. */
export function rollSave(c: Campaign, t: Token, ability: NonNullable<Character['spellAbility']>, dc: number, rng: Rng) {
  let mod = 0;
  const ch = t.kind === 'pc' ? c.characters.find((x) => x.id === t.refId) : undefined;
  const mon = t.kind === 'monster' ? [...SRD_MONSTERS, ...c.monsters].find((x) => x.id === t.refId) : undefined;
  if (ch) mod = abilityMod(ch.abilities[ability]) + (ch.saveProficiencies.includes(ability) ? proficiencyBonus(ch.level) : 0);
  else if (mon) mod = mon.saves?.[ability] ?? abilityMod(mon.abilities[ability]);
  const has = (...names: string[]) => names.some((n) => t.conditions.includes(n));
  if ((ability === 'str' || ability === 'dex') && has('Aturdido', 'Paralizado', 'Inconsciente', 'Petrificado')) return { ok: false, text: 'falla automáticamente' };
  const adv = ability === 'dex' ? (has('Esquivando') ? 1 : 0) - (has('Apresado') ? 1 : 0) : 0;
  const a = rng(20);
  const b = adv ? rng(20) : a;
  const total = (adv > 0 ? Math.max(a, b) : Math.min(a, b)) + mod;
  return { ok: total >= dc, text: `${total} ${total >= dc ? '✓' : '✗'}` };
}

export function addCondition(t: Token, name: string, rounds?: number) {
  if (!t.conditions.includes(name)) {
    t.conditions.push(name);
    pop(t, 'estado', name);
  }
  if (rounds) t.condRounds = { ...(t.condRounds ?? {}), [name]: rounds };
}

export function castSpell(c: Campaign, ch: Character, action: Extract<Action, { type: 'spell/cast' }>, d: Deps) {
  const own = ch.spells?.find((s) => s.id === action.spellId);
  const spell = own && spellOf(own);
  if (!spell) return d.fail('Ese personaje no tiene ese conjuro');
  if (spell.level > 0 && own.prepared === false && !own.always) return d.fail(`${spell.name} no está preparado`);
  const slot = spell.level === 0 ? 0 : Math.round(Number(action.slot) || spell.level);
  if (spell.level > 0 && (slot < spell.level || slot > 9)) return d.fail('Ese espacio es demasiado bajo');

  const caster = c.tokens.find((t) => t.kind === 'pc' && t.refId === ch.id);
  const ids = [...new Set(Array.isArray(action.targets) ? action.targets : [])];
  let targets = spell.target === 'self' ? (caster ? [caster] : []) : c.tokens.filter((t) => ids.includes(t.id) && !t.prop);
  targets = targets.filter((t) => !t.hidden || d.canControl(t));
  const max = maxTargets(spell, slot);
  // Conjuro de área colocado en el mapa: solo alcanza a quien esté dentro
  const area = areaOf(spell);
  const spot = area && action.at && Number.isFinite(action.at.x) && Number.isFinite(action.at.y) ? { x: Number(action.at.x), y: Number(action.at.y) } : null;
  const cells = area && spot ? areaCells(area, area.from === 'yo' ? (caster ?? null) : null, spot, c.map) : undefined;
  if (cells) targets = tokensIn(cells, targets);
  if (targets.length > max) return d.fail(`${spell.name} alcanza a ${max} ${max === 1 ? 'objetivo' : 'objetivos'} como máximo`);

  // Alcance, acción que cuesta y regla del conjuro como acción adicional
  const cost: Cost = spell.time === 'Adicional' ? 'adicional' : spell.time === 'Reacción' ? 'reaccion' : 'accion';
  const strict = !!caster && limited(c, caster);
  if (strict) {
    const busy = whyNot(c, caster, cost);
    if (busy) return d.fail(busy);
    if (spell.time === '1 minuto') return d.fail(`${spell.name} tarda 1 minuto: no da tiempo en combate`);
    if (spot && area!.from === 'punto') {
      const dist = distanceFeet(caster, { x: Math.floor(spot.x), y: Math.floor(spot.y), size: 1 }, c.map.feetPerCell);
      if (dist > spell.range) return d.fail(`Ese punto está a ${dist} pies y ${spell.name} llega a ${spell.range}`);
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
  }
  if (spell.level > 0 && (ch.slotsUsed?.[slot - 1] ?? 0) >= (ch.slots?.[slot - 1] ?? 0)) return d.fail(`No quedan espacios de nivel ${slot}`);
  if (strict) {
    spend(c, caster, cost, d.fail);
    if (cost === 'adicional') caster.turn!.bonusSpell = true;
    else if (cost === 'accion' && spell.level > 0) caster.turn!.leveledSpell = true;
  }

  // Espacio de conjuro
  if (spell.level > 0) {
    const used = Array.from({ length: 9 }, (_, i) => ch.slotsUsed?.[i] ?? 0);
    used[slot - 1] += 1;
    ch.slotsUsed = used;
  }

  const whisper = !!action.whisper || targets.some((t) => t.hidden) || !!caster?.hidden;
  const dc = spellDc(ch);
  const at = (t: Token) => ({ x: t.x + t.size / 2, y: t.y + t.size / 2, size: t.size });
  const fx: SpellFx | undefined =
    caster || targets.length || spot
      ? {
          name: spell.name, by: ch.name, kind: spell.fx, color: spell.color,
          from: caster ? at(caster) : null, to: spot && area!.from === 'punto' ? [{ ...spot, size: 1 }] : (targets.length ? targets : caster ? [caster] : []).map(at), cells,
          radius: spell.radius ? spell.radius / c.map.feetPerCell : 0,
        }
      : undefined;
  const extra = [
    spell.level > 0 ? `nv. ${slot}` : 'truco',
    spell.save ? `${ABILITY_LABEL[spell.save]} CD ${dc}` : '',
    spell.concentration ? 'concentración' : '',
  ].filter(Boolean);
  d.say({ text: `✨ ${ch.name} lanza ${spell.name} (${extra.join(' · ')}).`, fx }, whisper);

  // Solo una concentración a la vez
  if (spell.concentration && caster) {
    if (caster.conditions.includes('Concentración')) d.say({ text: `${ch.name} deja de concentrarse en su conjuro anterior.` }, whisper);
    addCondition(caster, 'Concentración');
  }

  const dice = spellDice(spell, slot, ch);
  const label = `${ch.name}: ${spell.name}`;
  const lines: string[] = [];
  const hurt = (t: Token, n: number) => {
    if (n !== 0 && d.canControl(t)) d.damage(t, n);
  };
  const affect = (t: Token) => {
    if (spell.condition && (d.canControl(t) || t === caster)) addCondition(t, spell.condition, spell.rounds);
  };
  const notes = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(', ');

  if (spell.attack) {
    const bonus = formatMod(spellAttack(ch));
    const t = targets[0];
    const edge = caster && t ? attackEdge(c, caster, t, spell.range) : { adv: [], dis: [] };
    const r = d.roll(rollExpr(action.mode, edge.adv.length > 0, edge.dis.length > 0) + bonus, `${label} — ataque`, whisper);
    const hit = r.crit === 'hit' || (r.crit !== 'miss' && (!t || r.total >= t.ac));
    if (hit) {
      const dmg = d.roll(r.crit === 'hit' ? critDamage(dice) : dice, `${label} — ${spell.damageType}`, whisper).total;
      if (t) {
        hurt(t, dmg);
        affect(t);
        lines.push(`${t.name}: impacta (${r.total}), ${notes(`${dmg} de ${spell.damageType}`, spell.fail)}`);
      }
    } else if (t) {
      pop(t, 'falla', 'Falla', whisper);
      lines.push(`${t.name}: falla (${r.total})`);
    }
  } else if (spell.darts) {
    // Dardos repartidos lo más parejo posible entre los objetivos
    const total = spell.darts + slot - spell.level;
    const list = targets.length ? targets : [null];
    list.forEach((t, i) => {
      const n = Math.floor(total / list.length) + (i < total % list.length ? 1 : 0);
      const dmg = d.roll(`${n}d4+${n}`, `${label} — ${n} ${n === 1 ? 'dardo' : 'dardos'}${t ? ` a ${t.name}` : ''}`, whisper).total;
      if (t) {
        hurt(t, dmg);
        lines.push(`${t.name}: ${dmg} de ${spell.damageType}`);
      }
    });
  } else if (spell.heal) {
    const n = d.roll(dice, `${label} — curación`, whisper).total;
    for (const t of targets) {
      hurt(t, -n);
      lines.push(`${t.name} recupera ${n} PG`);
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
    const dmg = dice ? d.roll(dice, `${label} — ${spell.damageType}`, whisper).total : 0;
    for (const t of targets) {
      const s = spell.save ? rollSave(c, t, spell.save, dc, d.rng) : null;
      const failed = !s || !s.ok;
      const n = failed || spell.onSave === 'igual' ? dmg : spell.onSave === 'mitad' ? Math.floor(dmg / 2) : 0;
      hurt(t, n);
      if (s?.ok && !n) pop(t, 'falla', 'Resiste', whisper);
      if (failed) affect(t);
      if (s || n) lines.push(`${t.name}: ${notes(s && `salvación ${s.text}`, n > 0 && `${n} de ${spell.damageType}`, failed && spell.fail, failed && s && spell.condition)}`);
    }
  }
  if (cells && !targets.length && spell.save) lines.push('No alcanza a nadie');
  if (lines.length) d.say({ text: lines.join(' · ') }, whisper);
}
