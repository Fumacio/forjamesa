// Detecta la cuadrícula de una imagen de mapa de batalla para ajustar columnas y filas
// y que la imagen ocupe todo el tablero.

export interface GridGuess {
  cols: number;
  rows: number;
  /** Píxeles por casilla detectados en la imagen (null si no se encontró cuadrícula). */
  cellPx: number | null;
}

const CANDIDATES = [50, 56, 60, 64, 70, 72, 75, 80, 90, 96, 100, 112, 120, 128, 140, 144, 150, 160, 180, 200, 250, 256, 300];

/**
 * Busca líneas de cuadrícula repetidas: suma el contraste entre columnas (y filas) vecinas y mira
 * qué periodo concentra más contraste en sus múltiplos. Si no hay una cuadrícula clara, usa las
 * medidas de la imagen (múltiplos de 70, 100, 140…) o, en último caso, unas 70 px por casilla.
 */
export function detectGrid(img: HTMLImageElement): GridGuess {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const byLines = fromLines(img);
  if (byLines) return byLines;

  const fits = (n: number, c: number) => {
    const r = n % c;
    return r <= 2 || c - r <= 2;
  };
  for (const c of [70, 100, 140, 50, 128, 256, 200, 150, 75, 64, 60, 80, 90, 96, 112, 120, 144, 160, 180, 250, 300, 56, 72]) {
    const cols = Math.round(w / c);
    const rows = Math.round(h / c);
    if (fits(w, c) && fits(h, c) && cols >= 6 && rows >= 6 && cols <= 80 && rows <= 80) return { cols, rows, cellPx: null };
  }
  const cols = Math.min(120, Math.max(8, Math.round(w / 70)));
  return { cols, rows: Math.min(120, Math.max(5, Math.round((cols * h) / w))), cellPx: null };
}

function fromLines(img: HTMLImageElement): GridGuess | null {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const k = Math.min(1, 2400 / Math.max(w, h)); // trabaja con una copia reducida
  const W = Math.max(1, Math.round(w * k));
  const H = Math.max(1, Math.round(h * k));
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, W, H);
  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, W, H).data;
  } catch {
    return null;
  }
  const lum = (i: number) => data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
  const colP = new Float32Array(W);
  const rowP = new Float32Array(H);
  for (let y = 1; y < H; y += 2)
    for (let x = 1; x < W; x++) {
      const i = (y * W + x) * 4;
      colP[x] += Math.abs(lum(i) - lum(i - 4));
    }
  for (let y = 1; y < H; y++)
    for (let x = 1; x < W; x += 2) {
      const i = (y * W + x) * 4;
      rowP[y] += Math.abs(lum(i) - lum(i - W * 4));
    }

  // Contraste medio en los múltiplos del periodo (con el mejor desfase) frente a la media general
  const score = (prof: Float32Array, p: number) => {
    const n = prof.length;
    if (p * 4 > n) return 0;
    let mean = 0;
    for (let i = 0; i < n; i++) mean += prof[i];
    mean /= n;
    if (!mean) return 0;
    let best = 0;
    const step = Math.max(1, Math.floor(p / 24));
    for (let off = 0; off < p; off += step) {
      let s = 0;
      let c = 0;
      for (let x = off; x < n; x += p) {
        const xi = Math.round(x);
        let m = prof[xi];
        if (xi > 0) m = Math.max(m, prof[xi - 1]);
        if (xi + 1 < n) m = Math.max(m, prof[xi + 1]);
        s += m;
        c++;
      }
      best = Math.max(best, s / c / mean);
    }
    return best;
  };

  const results = CANDIDATES.map((c) => {
    const p = c * k;
    return { c, s: (score(colP, p) + score(rowP, p)) / 2 };
  }).filter((r) => r.s > 0);
  if (!results.length) return null;
  const max = Math.max(...results.map((r) => r.s));
  if (max < 1.6) return null; // no hay líneas claramente repetidas
  // El periodo real y sus múltiplos puntúan parecido: se queda con el menor de los mejores
  const chosen = results.filter((r) => r.s >= max * 0.9).sort((a, b) => a.c - b.c)[0];
  const cols = Math.round(w / chosen.c);
  const rows = Math.round(h / chosen.c);
  if (cols < 4 || rows < 4 || cols > 120 || rows > 120) return null;
  return { cols, rows, cellPx: chosen.c };
}
