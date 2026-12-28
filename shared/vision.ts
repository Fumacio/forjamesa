// Paredes, puertas, luz y línea de visión. El servidor la usa para decidir qué recibe cada jugador.
import type { Campaign, Character, MapState, Token, Wall } from './types.ts';
import { raceInfo } from './classes.ts';
import { characterOf, monsterOf } from './turns.ts';
import { lightOf } from './traps.ts';

const solid = (w: Wall) => !(w.door && w.open);

function cross(ax: number, ay: number, bx: number, by: number, w: Wall): boolean {
  const d = (bx - ax) * (w.y2 - w.y1) - (by - ay) * (w.x2 - w.x1);
  if (!d) return false;
  const t = ((w.x1 - ax) * (w.y2 - w.y1) - (w.y1 - ay) * (w.x2 - w.x1)) / d;
  const u = ((w.x1 - ax) * (by - ay) - (w.y1 - ay) * (bx - ax)) / d;
  return t > 1e-6 && t < 1 - 1e-6 && u >= -1e-6 && u <= 1 + 1e-6;
}

/** ¿Hay una pared o puerta cerrada entre dos puntos (en casillas)? */
export const hitsWall = (walls: Wall[] | undefined, ax: number, ay: number, bx: number, by: number) => !!walls?.some((w) => solid(w) && cross(ax, ay, bx, by, w));

const SPOTS = [[0.5, 0.5], [0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]];
const seesCell = (walls: Wall[], px: number, py: number, x: number, y: number) => SPOTS.some(([dx, dy]) => !hitsWall(walls, px, py, x + dx, y + dy));

type Box = Pick<Token, 'x' | 'y' | 'size'>;
/** ¿Se ven dos fichas, al menos en parte? */
export function inSight(map: Pick<MapState, 'walls'>, a: Box, b: Box): boolean {
  const walls = map.walls ?? [];
  if (!walls.some(solid)) return true;
  const px = a.x + a.size / 2;
  const py = a.y + a.size / 2;
  for (let y = b.y; y < b.y + b.size; y++) for (let x = b.x; x < b.x + b.size; x++) if (seesCell(walls, px, py, x, y)) return true;
  return false;
}

/** ¿El paso de una casilla a otra atraviesa una pared? */
export const pathBlocked = (map: Pick<MapState, 'walls'>, a: Box, x: number, y: number) =>
  hitsWall(map.walls, a.x + a.size / 2, a.y + a.size / 2, x + a.size / 2, y + a.size / 2);

/** Pies de visión en la oscuridad: lo que diga la ficha, o lo que le toca por raza. */
export function darkvisionOf(c: Pick<Campaign, 'characters' | 'monsters'>, t: Token): number {
  const night = t.conditions.includes('Visión nocturna') ? 60 : 0;
  const ch = characterOf(c, t);
  if (ch) return Math.max(night, charDarkvision(ch));
  const m = monsterOf(c, t);
  const found = /visi[oó]n en la oscuridad[^.]*?(\d+)\s*(m|pies)/i.exec(m?.traits ?? '');
  return found ? (found[2] === 'm' ? Math.round(Number(found[1]) / 1.5) * 5 : Number(found[1])) : m ? 60 : night;
}
export function charDarkvision(ch: Pick<Character, 'darkvision' | 'race' | 'features'>): number {
  if (ch.darkvision !== undefined) return ch.darkvision;
  const names = [...(raceInfo(ch.race)?.traits.map(([n]) => n) ?? []), ...(ch.features?.map((f) => f.name) ?? [])].join('|').toLowerCase();
  return /oscuridad superior/.test(names) ? 120 : /visi[oó]n en la oscuridad/.test(names) ? 60 : 0;
}

// Lo que se ve desde un sitio no cambia mientras no cambien las paredes
const cache = new WeakMap<Wall[], Map<string, Set<string>>>();
const NONE: Wall[] = [];
function seenFrom(map: MapState, px: number, py: number, radius: number): Set<string> {
  const walls = map.walls ?? NONE;
  let byKey = cache.get(walls);
  if (!byKey) cache.set(walls, (byKey = new Map()));
  const key = [px, py, radius, map.cols, map.rows, walls.map((w) => (w.open ? 1 : 0)).join('')].join('|');
  const hit = byKey.get(key);
  if (hit) return hit;
  if (byKey.size > 400) byKey.clear();
  const out = new Set<string>();
  const r = Number.isFinite(radius) ? radius : map.cols + map.rows;
  for (let y = Math.max(0, Math.floor(py - r)); y < Math.min(map.rows, Math.ceil(py + r)); y++)
    for (let x = Math.max(0, Math.floor(px - r)); x < Math.min(map.cols, Math.ceil(px + r)); x++)
      if (Math.hypot(x + 0.5 - px, y + 0.5 - py) <= r + 0.5 && seesCell(walls, px, py, x, y)) out.add(`${x},${y}`);
  byKey.set(key, out);
  return out;
}

type Seen = Pick<Campaign, 'characters' | 'monsters' | 'map' | 'tokens'>;
const middle = (t: Token) => [t.x + t.size / 2, t.y + t.size / 2] as const;
/** Casillas con luz brillante de antorchas, conjuros y demás. */
function brightCells(c: Seen, times = 1): Set<string> {
  const out = new Set<string>();
  for (const t of c.tokens) if (t.onMap && lightOf(t)) for (const k of seenFrom(c.map, ...middle(t), (lightOf(t) * times) / c.map.feetPerCell)) out.add(k);
  return out;
}
/** De las casillas que se ven, las que están en penumbra. */
export function dimCells(c: Seen, seen: Set<string>): string[] {
  if (!c.map.light || c.map.light === 'dia') return [];
  const bright = brightCells(c);
  return [...seen].filter((k) => !bright.has(k));
}
/** Luz de una casilla para esa ficha: 0 a oscuras, 1 penumbra, 2 buena luz. */
export function lightLevel(c: Seen, x: number, y: number, t: Token): 0 | 1 | 2 {
  if (!c.map.light || c.map.light === 'dia') return 2;
  const k = `${x},${y}`;
  if (brightCells(c).has(k)) return 2;
  if (c.map.light === 'penumbra' || brightCells(c, 2).has(k)) return 1;
  return Math.hypot(x + 0.5 - middle(t)[0], y + 0.5 - middle(t)[1]) * c.map.feetPerCell <= Math.max(darkvisionOf(c, t), c.map.feetPerCell) ? 1 : 0;
}

/** Casillas que ven ahora mismo esas fichas, con las paredes y la luz del mapa. */
export function visibleCells(c: Seen, viewers: Token[]): Set<string> {
  const { map } = c;
  const out = new Set<string>();
  const mid = middle;
  const dark = map.light === 'oscuridad';
  // Luz brillante y, otro tanto más allá, luz tenue
  const lit = dark ? brightCells(c, 2) : new Set<string>();
  for (const t of viewers) {
    if (!t.onMap || t.conditions.includes('Cegado')) continue;
    const all = seenFrom(map, ...mid(t), Infinity);
    if (!dark) {
      for (const k of all) out.add(k);
      continue;
    }
    for (const k of seenFrom(map, ...mid(t), Math.max(t.size / 2 + 1, darkvisionOf(c, t) / map.feetPerCell))) out.add(k);
    for (const k of lit) if (all.has(k)) out.add(k);
  }
  return out;
}

export const inCells = (t: Box, cells: Set<string>) => {
  for (let y = t.y; y < t.y + t.size; y++) for (let x = t.x; x < t.x + t.size; x++) if (cells.has(`${x},${y}`)) return true;
  return false;
};
