import type { SpellFx } from '../../shared/types.ts';

/** Centro del área de un conjuro: el punto medio entre los objetivos. */
export function fxCenter(f: SpellFx) {
  const n = Math.max(1, f.to.length);
  return { x: f.to.reduce((s, t) => s + t.x, 0) / n, y: f.to.reduce((s, t) => s + t.y, 0) / n };
}

/** Lados del contorno de un grupo de casillas: [x1, y1, x2, y2]. */
export function zoneEdges(cells: [number, number][]): [number, number, number, number][] {
  const set = new Set(cells.map(([x, y]) => `${x},${y}`));
  const out: [number, number, number, number][] = [];
  for (const [x, y] of cells) {
    if (!set.has(`${x},${y - 1}`)) out.push([x, y, x + 1, y]);
    if (!set.has(`${x},${y + 1}`)) out.push([x, y + 1, x + 1, y + 1]);
    if (!set.has(`${x - 1},${y}`)) out.push([x, y, x, y + 1]);
    if (!set.has(`${x + 1},${y}`)) out.push([x + 1, y, x + 1, y + 1]);
  }
  return out;
}

/** Extremo de un rayo en línea: la casilla más lejana de quien lo lanza. */
export function lineEnd(f: SpellFx): { x: number; y: number } | null {
  if (f.type !== 'relámpago' || f.kind !== 'onda' || !f.from || !f.cells?.length) return null;
  const far = f.cells.map(([x, y]) => ({ x: x + 0.5, y: y + 0.5, d: Math.hypot(x + 0.5 - f.from!.x, y + 0.5 - f.from!.y) })).sort((a, b) => b.d - a.d)[0];
  // Un estallido alrededor o una nube no es una línea: ocupa mucho más que su largo
  return f.cells.length <= far.d * 2.2 + 2 ? far : null;
}

/** Color y movimiento de las chispas según el tipo de daño. */
export const ELEMENT: Record<string, { color: string; rise: number; spread: number }> = {
  fuego: { color: '#ff8a2a', rise: 1.5, spread: 1.1 },
  frío: { color: '#a8e6ff', rise: -0.4, spread: 1.3 },
  relámpago: { color: '#9fd0ff', rise: 0.5, spread: 1.9 },
  trueno: { color: '#cfe4ff', rise: 0.2, spread: 2.1 },
  ácido: { color: '#a8e04a', rise: -0.6, spread: 1 },
  veneno: { color: '#7fce6a', rise: 0.7, spread: 0.8 },
  necrótico: { color: '#9a6bd0', rise: 1, spread: 0.6 },
  radiante: { color: '#ffe59a', rise: 1.8, spread: 0.7 },
  psíquico: { color: '#ff8fd8', rise: 0.8, spread: 1 },
  fuerza: { color: '#c0a4ff', rise: 0.4, spread: 1.5 },
};
