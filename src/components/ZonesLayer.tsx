// Zonas de conjuros que siguen en el mapa 2D: contorno, relleno y dibujos del elemento.
import { memo, type CSSProperties } from 'react';
import type { ActiveEffect } from '../../shared/types.ts';
import { ruleOf } from '../../shared/zones.ts';
import { zoneEdges } from '../lib/fxCenter.ts';
import { GLYPHS, glyphOf } from './SpellGlyph.tsx';

export default memo(function ZonesLayer({ effects, cell }: { effects: ActiveEffect[] | undefined; cell: number }) {
  const list = effects?.filter((e) => e.zone?.cells.length);
  if (!list?.length) return null;
  return (
    <svg className="zones" width="100%" height="100%" aria-hidden>
      {list.map((e) => {
        const z = e.zone!;
        const rule = ruleOf(e);
        const glyph = GLYPHS[rule ? glyphOf(rule) : 'runa'];
        const top = Math.min(...z.cells.map(([, y]) => y));
        const mid = z.cells.filter(([, y]) => y === top).map(([x]) => x);
        const few = z.cells.length < 9;
        const lone = z.cells.length === 1;
        const bottom = Math.max(...z.cells.map(([, y]) => y)) + 1;
        const k = lone ? 0.7 : 0.4;
        return (
          <g key={e.id} className={`zone ${rule?.zone?.dark ? 'dark' : ''}`} style={{ ['--spell' as string]: e.color } as CSSProperties}>
            <path className="zone-fill" d={z.cells.map(([x, y]) => `M${x * cell} ${y * cell}h${cell}v${cell}h${-cell}z`).join('')} />
            <path className="zone-edge" d={zoneEdges(z.cells).map(([a, b, c, d]) => `M${a * cell} ${b * cell}L${c * cell} ${d * cell}`).join('')} />
            {z.cells.map(([x, y], i) =>
              few || (x * 7 + y * 13) % 5 === 0 ? (
                <g key={`${x},${y}`} transform={`translate(${(x + (1 - k) / 2) * cell} ${(y + (1 - k) / 2) * cell}) scale(${(cell * k) / 24})`}>
                  <path className={`zone-mote ${lone ? 'lone' : ''}`} d={glyph} fillRule="evenodd" style={{ animationDelay: `${-((i * 0.37) % 3)}s` }} />
                </g>
              ) : null,
            )}
            <text x={((mid[0] + mid[mid.length - 1] + 1) / 2) * cell} y={few ? bottom * cell + cell * 0.28 : top * cell - cell * 0.1} fontSize={cell * 0.28}>
              {e.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
});
