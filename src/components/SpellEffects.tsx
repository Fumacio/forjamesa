// Efectos de conjuros y golpes sobre el mapa 2D (los de la mesa 3D están en three/spellFx.ts).
import type { CSSProperties } from 'react';
import type { SpellFx } from '../../shared/types.ts';
import { ELEMENT, fxCenter, lineEnd } from '../lib/fxCenter.ts';
import { CellsLayer } from './MapOverlays.tsx';

const PHYSICAL = /contundente|cortante|perforante/;

/** Rayo quebrado entre dos puntos; la semilla lo hace igual para todos. */
function zigzag(a: { x: number; y: number }, b: { x: number; y: number }, cell: number) {
  const n = Math.max(4, Math.round(Math.hypot(b.x - a.x, b.y - a.y) * 1.6));
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return Array.from({ length: n + 1 }, (_, i) => {
    const k = i / n;
    const off = i === 0 || i === n ? 0 : Math.sin(i * 12.9898) * 0.28;
    return `${i ? 'L' : 'M'}${(a.x + (b.x - a.x) * k - ((b.y - a.y) / len) * off) * cell} ${(a.y + (b.y - a.y) * k + ((b.x - a.x) / len) * off) * cell}`;
  }).join('');
}

export default function SpellEffects({ fx, cell }: { fx: (SpellFx & { id: string })[]; cell: number }) {
  return (
    <>
      {fx.map((f) => {
        const from = f.from ?? f.to[0];
        const el = ELEMENT[f.type ?? ''];
        const ring = (x: number, y: number, r: number, key: string, late = false) => (
          <span key={key} className={`fx-ring ${late ? 'late' : ''}`} style={{ left: (x - r) * cell, top: (y - r) * cell, width: 2 * r * cell, height: 2 * r * cell }} />
        );
        const c = fxCenter(f);
        const arrow = PHYSICAL.test(f.type ?? '');
        const line = lineEnd(f);
        const bolt = line ?? (f.type === 'relámpago' && f.kind === 'proyectil' && f.from);
        const late = f.kind === 'proyectil';
        return (
          <div key={f.id} className="spell-fx" style={{ ['--spell' as string]: el?.color ?? f.color } as CSSProperties} aria-hidden>
            {bolt && (
              <svg className="fx-lightning" width="100%" height="100%">
                {(line ? [line] : f.to).map((t, i) => (
                  <path key={i} d={zigzag(from, t, cell)} strokeWidth={cell * 0.09} />
                ))}
              </svg>
            )}
            {f.kind === 'proyectil' &&
              !bolt &&
              f.to.map((t, i) => (
                <span
                  key={`p${i}`}
                  className={arrow ? 'fx-arrow' : 'fx-bolt'}
                  style={
                    {
                      left: from.x * cell, top: from.y * cell, width: cell * (arrow ? 0.7 : 0.36), height: cell * (arrow ? 0.07 : 0.36), animationDelay: `${i * 70}ms`,
                      ['--dx' as string]: `${(t.x - from.x) * cell}px`, ['--dy' as string]: `${(t.y - from.y) * cell}px`, ['--turn' as string]: `${Math.atan2(t.y - from.y, t.x - from.x)}rad`,
                    } as CSSProperties
                  }
                />
              ))}
            {f.kind === 'tajo' &&
              f.to.map((t, i) => (
                <svg key={i} className="fx-slash" viewBox="-50 -50 100 100" style={{ left: (t.x - t.size * 0.75) * cell, top: (t.y - t.size * 0.75) * cell, width: t.size * 1.5 * cell, height: t.size * 1.5 * cell, rotate: `${Math.atan2(t.y - from.y, t.x - from.x)}rad` }}>
                  <path d="M-8 -44C30 -30 34 26 -12 44 16 22 14 -20 -8 -44Z" />
                </svg>
              ))}
            {f.cells?.length ? <CellsLayer cells={f.cells} cell={cell} className="fx-cells" /> : null}
            {f.kind === 'onda' && !f.cells?.length && ring(c.x, c.y, Math.max(0.8, f.radius), 'area')}
            {f.kind !== 'tajo' && !arrow && f.to.map((t, i) => ring(t.x, t.y, t.size * 0.8, `t${i}`, late))}
            {f.kind !== 'tajo' &&
              !arrow &&
              f.to.slice(0, 8).flatMap((t, i) =>
                Array.from({ length: 9 }, (_, j) => {
                  const a = (j / 9) * Math.PI * 2 + i;
                  const r = cell * t.size * (0.55 + 0.35 * ((j * 0.618) % 1)) * (el?.spread ?? 1);
                  return (
                    <span
                      key={`s${i}-${j}`}
                      className={`fx-spark ${late ? 'late' : ''}`}
                      style={{ left: t.x * cell, top: t.y * cell, width: cell * 0.13, height: cell * 0.13, ['--dx' as string]: `${Math.cos(a) * r}px`, ['--dy' as string]: `${Math.sin(a) * r - (el?.rise ?? 0.5) * cell * 0.35}px` } as CSSProperties}
                    />
                  );
                }),
              )}
          </div>
        );
      })}
    </>
  );
}
