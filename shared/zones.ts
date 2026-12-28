// Conjuros que siguen en el mapa: a quién afecta cada zona, cuánto cuesta cruzarla y por dónde pasa una ficha.
import type { ActiveEffect, Campaign, Token } from './types.ts';
import { SPELL_BY_ID, type Spell } from './spells.ts';
import { sideOf } from './turns.ts';

export const ruleOf = (e: Pick<ActiveEffect, 'spell' | 'rule'>): Spell | undefined => e.rule ?? SPELL_BY_ID.get(e.spell);

type Box = Pick<Token, 'x' | 'y' | 'size'>;
type Table = { map: Pick<Campaign['map'], 'feetPerCell'>; tokens?: Token[]; effects?: ActiveEffect[] };

export function inZone(e: ActiveEffect, t: Box): boolean {
  return !!e.zone?.cells.some(([x, y]) => x >= t.x && x < t.x + t.size && y >= t.y && y < t.y + t.size);
}

/** ¿Esa zona le hace algo a esa ficha? Quien la lanzó elige a quién dejar fuera. */
export function affectedBy(tokens: Token[] | undefined, e: ActiveEffect, t: Token): boolean {
  const z = e.zone;
  if (!z || t.prop || t.kind === 'object' || z.safe.includes(t.id)) return false;
  if (!ruleOf(e)?.zone?.foes || z.also.includes(t.id)) return true;
  const caster = tokens?.find((x) => x.id === e.caster);
  return t.id !== e.caster && (!caster || sideOf(caster) !== sideOf(t));
}

/** Posiciones por las que pasa una ficha al ir en línea recta, sin contar la de salida. */
export function stepsTo(t: Pick<Token, 'x' | 'y'>, x: number, y: number): { x: number; y: number }[] {
  const n = Math.max(Math.abs(x - t.x), Math.abs(y - t.y));
  return Array.from({ length: n }, (_, i) => ({ x: Math.round(t.x + ((x - t.x) * (i + 1)) / n), y: Math.round(t.y + ((y - t.y) * (i + 1)) / n) }));
}

/** ¿Esa casilla es terreno difícil para la ficha? */
export const hardAt = (c: Table, t: Token, at: { x: number; y: number }) =>
  !!c.effects?.some((e) => {
    const rule = ruleOf(e)?.zone;
    return rule?.hard && (rule.follow || !t.conditions.includes('Volando')) && affectedBy(c.tokens, e, t) && inZone(e, { ...at, size: t.size });
  });

/** Pies que cuesta el recorrido: arrastrarse y el terreno difícil suman un pie extra por cada pie. */
export function pathCost(c: Table, t: Token, x: number, y: number): number {
  const prone = t.conditions.includes('Derribado') ? 1 : 0;
  return stepsTo(t, x, y).reduce((sum, at) => sum + c.map.feetPerCell * (1 + prone + (hardAt(c, t, at) ? 1 : 0)), 0);
}

export const silenced = (c: Pick<Campaign, 'effects'>, t: Token) => c.effects?.find((e) => ruleOf(e)?.zone?.silent && inZone(e, t));
