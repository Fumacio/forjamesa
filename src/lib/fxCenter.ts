import type { SpellFx } from '../../shared/types.ts';

/** Centro del área de un conjuro: el punto medio entre los objetivos. */
export function fxCenter(f: SpellFx) {
  const n = Math.max(1, f.to.length);
  return { x: f.to.reduce((s, t) => s + t.x, 0) / n, y: f.to.reduce((s, t) => s + t.y, 0) / n };
}
