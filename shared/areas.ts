// Áreas de conjuros y rasgos sobre la cuadrícula: qué casillas cubren y a quién alcanzan.
import type { Token } from './types.ts';
import type { Spell } from './spells.ts';

export type Shape = 'circulo' | 'cuadrado' | 'cono' | 'linea' | 'muro';
export interface Area {
  shape: Shape;
  feet: number; // radio, lado o largo
  from: 'punto' | 'yo'; // se coloca en un punto, o sale de quien la lanza hacia un punto
}
export interface Point {
  x: number; // en casillas, con decimales
  y: number;
}

const AREAS: Record<string, Area> = {
  'fuego-feerico': { shape: 'cuadrado', feet: 20, from: 'punto' },
  grasa: { shape: 'cuadrado', feet: 10, from: 'punto' },
  telarana: { shape: 'cuadrado', feet: 20, from: 'punto' },
  enredar: { shape: 'cuadrado', feet: 20, from: 'punto' },
  'patron-hipnotico': { shape: 'cuadrado', feet: 30, from: 'punto' },
  'ola-atronadora': { shape: 'cuadrado', feet: 15, from: 'yo' },
  'manos-ardientes': { shape: 'cono', feet: 15, from: 'yo' },
  'cono-de-frio': { shape: 'cono', feet: 60, from: 'yo' },
  relampago: { shape: 'linea', feet: 100, from: 'yo' },
  'espiritus-guardianes': { shape: 'circulo', feet: 15, from: 'yo' },
  'nube-de-dagas': { shape: 'cuadrado', feet: 5, from: 'punto' },
  'esfera-flamigera': { shape: 'cuadrado', feet: 15, from: 'punto' },
  'muro-de-fuego': { shape: 'muro', feet: 60, from: 'punto' },
  'muro-de-viento': { shape: 'muro', feet: 50, from: 'punto' },
  'muro-de-hielo': { shape: 'muro', feet: 60, from: 'punto' },
  'barrera-de-cuchillas': { shape: 'muro', feet: 100, from: 'punto' },
};

/** Área de un conjuro que alcanza a «todos los que estén dentro». null = se eligen objetivos sueltos. */
export function areaOf(s: Pick<Spell, 'id' | 'target' | 'max' | 'radius' | 'range' | 'text' | 'teleport' | 'summon'>): Area | null {
  if (s.teleport || s.summon) return { shape: 'cuadrado', feet: 5, from: 'punto' };
  if (AREAS[s.id]) return AREAS[s.id];
  if (s.target !== 'many' || s.max) return null;
  const text = s.text.toLowerCase();
  const size = (re: RegExp) => {
    const m = re.exec(text);
    if (!m) return 0;
    const n = Number(m[1].replace(',', '.'));
    return /^m/.test(m[2]) ? Math.round(n / 1.5) * 5 : n;
  };
  const cone = size(/cono[^.]{0,25}?(\d+(?:[.,]\d+)?)\s*(pies|m)/);
  if (cone) return { shape: 'cono', feet: cone, from: 'yo' };
  const line = size(/l[ií]nea[^.]{0,30}?(\d+(?:[.,]\d+)?)\s*(pies|m)/);
  if (line) return { shape: 'linea', feet: line, from: 'yo' };
  const cube = size(/(?:cubo|cuadrado)[^.]{0,25}?(\d+(?:[.,]\d+)?)\s*(pies|m)/);
  if (cube) return { shape: 'cuadrado', feet: cube, from: s.range > 15 ? 'punto' : 'yo' };
  return s.radius ? { shape: 'circulo', feet: s.radius, from: s.range > 5 ? 'punto' : 'yo' } : null;
}

export const AREA_LABEL: Record<Shape, string> = { circulo: 'radio', cuadrado: 'cuadrado', cono: 'cono', linea: 'línea', muro: 'muro' };

/** Casillas que cubre el área. `origin` es quien la lanza; `at`, el punto al que apunta. */
export function areaCells(a: Area, origin: Pick<Token, 'x' | 'y' | 'size'> | null, at: Point, map: { cols: number; rows: number; feetPerCell: number }): [number, number][] {
  const n = Math.max(1, Math.round(a.feet / map.feetPerCell));
  const c = origin ? { x: origin.x + origin.size / 2, y: origin.y + origin.size / 2 } : at;
  const half = origin ? origin.size / 2 : 0.5;
  const out: [number, number][] = [];
  const add = (test: (x: number, y: number) => boolean, cx: number, cy: number, r: number) => {
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(map.rows - 1, Math.ceil(cy + r)); y++)
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(map.cols - 1, Math.ceil(cx + r)); x++) if (test(x + 0.5, y + 0.5)) out.push([x, y]);
  };
  if (a.shape === 'circulo') {
    // En el propio lanzador, el radio se mide desde su borde
    const p = a.from === 'yo' ? c : { x: Math.round(at.x), y: Math.round(at.y) };
    const r = n + (a.from === 'yo' ? half : 0);
    add((x, y) => Math.hypot(x - p.x, y - p.y) <= r, p.x, p.y, r);
    return out;
  }
  if (a.shape === 'muro') {
    // Atravesado respecto de quien lo levanta, de un espesor
    const dx = origin ? at.x - c.x : 0;
    const dy = origin ? at.y - c.y : 1;
    const len = Math.hypot(dx, dy) || 1;
    const seen = new Set<string>();
    for (let i = 0; i < n; i += 0.5) {
      const k = i - (n - 1) / 2;
      const x = Math.floor(at.x - (dy / len) * k);
      const y = Math.floor(at.y + (dx / len) * k);
      if (x < 0 || y < 0 || x >= map.cols || y >= map.rows || seen.has(`${x},${y}`)) continue;
      seen.add(`${x},${y}`);
      out.push([x, y]);
    }
    return out;
  }
  if (a.shape === 'cuadrado') {
    let x0 = Math.round(at.x - n / 2);
    let y0 = Math.round(at.y - n / 2);
    if (a.from === 'yo' && origin) {
      // Pegado a quien lo lanza, hacia donde apunta
      const dx = at.x - c.x;
      const dy = at.y - c.y;
      const big = Math.max(Math.abs(dx), Math.abs(dy)) || 1;
      const side = (d: number, p: number, mid: number) => (d / big > 0.5 ? p + origin.size : d / big < -0.5 ? p - n : Math.round(mid - n / 2));
      x0 = side(dx, origin.x, c.x);
      y0 = side(dy, origin.y, c.y);
    }
    for (let y = Math.max(0, y0); y < Math.min(map.rows, y0 + n); y++) for (let x = Math.max(0, x0); x < Math.min(map.cols, x0 + n); x++) out.push([x, y]);
    return out;
  }
  const len = Math.hypot(at.x - c.x, at.y - c.y) || 1;
  const ux = (at.x - c.x) / len;
  const uy = (at.y - c.y) / len;
  const inside = (x: number, y: number) => {
    if (origin && x > origin.x && x < origin.x + origin.size && y > origin.y && y < origin.y + origin.size) return false;
    const along = (x - c.x) * ux + (y - c.y) * uy;
    const off = Math.abs((x - c.x) * uy - (y - c.y) * ux);
    if (along <= 0 || along > n + half) return false;
    // El cono es tan ancho como la distancia recorrida
    return a.shape === 'linea' ? off <= 0.55 : off <= Math.max(0.5, (along - half + 0.5) / 2) + 0.05 && Math.hypot(x - c.x, y - c.y) <= n + half + 0.3;
  };
  add(inside, c.x, c.y, n + half + 1);
  return out;
}

/** Fichas que tienen alguna casilla dentro del área. */
export function tokensIn<T extends Pick<Token, 'x' | 'y' | 'size'>>(cells: [number, number][], tokens: T[]): T[] {
  const set = new Set(cells.map(([x, y]) => `${x},${y}`));
  return tokens.filter((t) => {
    for (let y = t.y; y < t.y + t.size; y++) for (let x = t.x; x < t.x + t.size; x++) if (set.has(`${x},${y}`)) return true;
    return false;
  });
}
