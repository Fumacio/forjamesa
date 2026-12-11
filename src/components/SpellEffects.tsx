// Efectos de conjuros sobre el mapa 2D (los de la mesa 3D están en three/spellFx.ts).
import type { CSSProperties } from 'react';
import type { SpellFx } from '../../shared/types.ts';
import { fxCenter } from '../lib/fxCenter.ts';
import { CellsLayer } from './MapOverlays.tsx';

export default function SpellEffects({ fx, cell }: { fx: (SpellFx & { id: string })[]; cell: number }) {
  return (
    <>
      {fx.map((f) => {
        const from = f.from ?? f.to[0];
        const ring = (x: number, y: number, r: number, key: string, late = false) => (
          <span key={key} className={`fx-ring ${late ? 'late' : ''}`} style={{ left: (x - r) * cell, top: (y - r) * cell, width: 2 * r * cell, height: 2 * r * cell }} />
        );
        const c = fxCenter(f);
        return (
          <div key={f.id} className="spell-fx" style={{ ['--spell' as string]: f.color } as CSSProperties} aria-hidden>
            {f.kind === 'proyectil' &&
              f.to.map((t, i) => (
                <span
                  key={`p${i}`}
                  className="fx-bolt"
                  style={{ left: from.x * cell, top: from.y * cell, width: cell * 0.36, height: cell * 0.36, ['--dx' as string]: `${(t.x - from.x) * cell}px`, ['--dy' as string]: `${(t.y - from.y) * cell}px` } as CSSProperties}
                />
              ))}
            {f.cells?.length ? <CellsLayer cells={f.cells} cell={cell} className="fx-cells" /> : null}
            {f.kind === 'onda' && !f.cells?.length && ring(c.x, c.y, Math.max(1, f.radius), 'area')}
            {f.to.map((t, i) => ring(t.x, t.y, t.size * 0.8, `t${i}`, f.kind !== 'aura'))}
          </div>
        );
      })}
    </>
  );
}
