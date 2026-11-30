// Terreno pintado por casillas: se dibuja en un canvas con la textura de cada suelo
// y bordes suavizados. Lo usan el tablero 2D (como capa) y el 3D (como textura).
import type { MapState } from '../../shared/types.ts';
import { TERRAINS, terrainUrl } from '../../shared/terrains.ts';

const images = new Map<string, Promise<HTMLImageElement>>();
function loadTerrain(id: string) {
  let p = images.get(id);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = terrainUrl(id);
    });
    images.set(id, p);
  }
  return p;
}

/** Píxeles por casilla del canvas de pintura (limitado para no pasar de ~4096 px). */
export const paintPx = (map: Pick<MapState, 'cols' | 'rows'>) => Math.max(8, Math.min(48, Math.floor(4096 / Math.max(map.cols, map.rows))));

const makeCanvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

/** Dibuja todas las zonas pintadas. Devuelve null si no hay ninguna. */
export async function renderPaint(map: Pick<MapState, 'cols' | 'rows' | 'tiles'>): Promise<HTMLCanvasElement | null> {
  const entries = Object.entries(map.tiles ?? {});
  if (!entries.length) return null;
  const px = paintPx(map);
  const W = map.cols * px;
  const H = map.rows * px;
  const out = makeCanvas(W, H);
  const octx = out.getContext('2d')!;

  const byTerrain = new Map<string, [number, number][]>();
  for (const [k, id] of entries) {
    const [x, y] = k.split(',').map(Number);
    if (x >= map.cols || y >= map.rows) continue;
    if (!byTerrain.has(id)) byTerrain.set(id, []);
    byTerrain.get(id)!.push([x, y]);
  }

  const mask = makeCanvas(W, H);
  const soft = makeCanvas(W, H);
  const layer = makeCanvas(W, H);
  for (const [id, cells] of byTerrain) {
    const def = TERRAINS.find((t) => t.id === id);
    if (!def) continue;
    let img: HTMLImageElement;
    try {
      img = await loadTerrain(id);
    } catch {
      continue;
    }
    // Máscara de las casillas, desenfocada para que los bordes se fundan con el suelo de abajo
    const m = mask.getContext('2d')!;
    m.clearRect(0, 0, W, H);
    m.fillStyle = '#fff';
    for (const [x, y] of cells) m.fillRect(x * px - 1, y * px - 1, px + 2, px + 2);
    const s = soft.getContext('2d')!;
    s.clearRect(0, 0, W, H);
    s.filter = `blur(${Math.max(1, px * 0.16)}px)`;
    s.drawImage(mask, 0, 0);
    s.filter = 'none';
    // Textura repetida a la misma escala que el fondo, recortada por la máscara
    const l = layer.getContext('2d')!;
    l.globalCompositeOperation = 'source-over';
    l.clearRect(0, 0, W, H);
    const pattern = l.createPattern(img, 'repeat')!;
    pattern.setTransform(new DOMMatrix().scale((def.tile * px) / img.width));
    l.fillStyle = pattern;
    l.fillRect(0, 0, W, H);
    l.globalCompositeOperation = 'destination-in';
    l.drawImage(soft, 0, 0);
    l.drawImage(soft, 0, 0); // dos pasadas: interior opaco, borde suave
    octx.drawImage(layer, 0, 0);
  }
  return out;
}

/** Casillas por las que pasa una línea (Bresenham), para trazos de pincel continuos. */
export function lineCells(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  const out: [number, number][] = [];
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (let i = 0; i < 1000; i++) {
    out.push([x, y]);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
  return out;
}

/** Casillas que cubre un pincel de `size`×`size` centrado en (cx, cy). */
export function brushArea(cx: number, cy: number, size: number, cols: number, rows: number): string[] {
  const a = -Math.floor((size - 1) / 2);
  const b = Math.ceil((size - 1) / 2);
  const out: string[] = [];
  for (let dy = a; dy <= b; dy++)
    for (let dx = a; dx <= b; dx++) {
      const x = cx + dx;
      const y = cy + dy;
      if (x >= 0 && y >= 0 && x < cols && y < rows) out.push(`${x},${y}`);
    }
  return out;
}
