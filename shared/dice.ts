import type { RollResult, DiceTermResult } from './types.ts';

export type Rng = (sides: number) => number;

/** Dado por defecto (Math.random). El servidor inyecta uno criptográfico. */
export const defaultRng: Rng = (sides) => 1 + Math.floor(Math.random() * sides);

const TERM = /^(\d*)d(\d+|%)(?:(kh|kl|dh|dl|k)(\d+))?$/i;

export class DiceError extends Error {}

/**
 * Evalúa expresiones como "1d20+5", "2d20kh1+3" (ventaja), "4d6dl1", "d%", "1d8+1d6-1".
 */
export function roll(expression: string, rng: Rng = defaultRng): RollResult {
  const clean = expression.replace(/\s+/g, '').toLowerCase();
  if (!clean) throw new DiceError('Expresión vacía');
  if (clean.length > 120) throw new DiceError('Expresión demasiado larga');

  const parts = clean.match(/[+-]?[^+-]+/g);
  if (!parts || parts.join('') !== clean) throw new DiceError(`No entiendo "${expression}"`);

  const terms: DiceTermResult[] = [];
  let total = 0;
  let modifier = 0;
  let diceCount = 0;

  for (const raw of parts) {
    const sign = raw.startsWith('-') ? -1 : 1;
    const body = raw.replace(/^[+-]/, '');
    if (/^\d+$/.test(body)) {
      const n = Number(body) * sign;
      modifier += n;
      total += n;
      continue;
    }
    const m = TERM.exec(body);
    if (!m) throw new DiceError(`Término inválido "${body}"`);
    const count = m[1] ? Number(m[1]) : 1;
    const sides = m[2] === '%' ? 100 : Number(m[2]);
    if (count < 1 || count > 100) throw new DiceError('Entre 1 y 100 dados por término');
    if (sides < 2 || sides > 1000) throw new DiceError('Dados de 2 a 1000 caras');
    diceCount += count;
    if (diceCount > 200) throw new DiceError('Demasiados dados');

    const rolls = Array.from({ length: count }, () => rng(sides));
    let kept = [...rolls];
    if (m[3]) {
      const op = m[3] === 'k' ? 'kh' : m[3];
      const k = Number(m[4]);
      const sorted = [...rolls].sort((a, b) => a - b);
      if (op === 'kh') kept = sorted.slice(Math.max(0, count - k));
      else if (op === 'kl') kept = sorted.slice(0, k);
      else if (op === 'dh') kept = sorted.slice(0, Math.max(0, count - k));
      else if (op === 'dl') kept = sorted.slice(k);
    }
    const sum = kept.reduce((a, b) => a + b, 0) * sign;
    total += sum;
    terms.push({ expr: (sign < 0 ? '-' : '') + body, rolls, kept });
  }

  if (terms.length === 0 && parts.length === 0) throw new DiceError('Sin dados');

  const result: RollResult = { expression: clean, total, terms, modifier };
  // Crítico / pifia: un único d20 que decide la tirada
  const d20s = terms.filter((t) => /d20/.test(t.expr) && !t.expr.startsWith('-'));
  if (d20s.length === 1 && d20s[0].kept.length === 1) {
    if (d20s[0].kept[0] === 20) result.crit = 'hit';
    else if (d20s[0].kept[0] === 1) result.crit = 'miss';
  }
  return result;
}

/** Duplica los dados de una expresión de daño (crítico 5e). */
export function critDamage(expression: string): string {
  return expression.replace(/(\d*)d(\d+)/gi, (_, n, s) => `${(Number(n) || 1) * 2}d${s}`);
}

export function formatMod(n: number): string {
  return n >= 0 ? `+${n}` : `${n}`;
}
