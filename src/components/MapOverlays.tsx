// Capas del mapa 2D: paredes y puertas, áreas de conjuros y resultados que flotan.
import type { CSSProperties } from 'react';
import type { Token, Wall } from '../../shared/types.ts';
import type { LivePop } from '../lib/useCampaign.ts';

export function WallsLayer({ walls, cell, isGm, draft, erasing }: { walls: Wall[]; cell: number; isGm: boolean; draft: (Omit<Wall, 'id'> & { door?: boolean }) | null; erasing: boolean }) {
  const w = cell * 0.12;
  return (
    <svg className={`walls ${erasing ? 'erasing' : ''}`} width="100%" height="100%">
      {walls.map((x) => {
        const p = { x1: x.x1 * cell, y1: x.y1 * cell, x2: x.x2 * cell, y2: x.y2 * cell };
        if (!x.door) return (
          <g key={x.id} data-wall={x.id}>
            <line {...p} className="wall-edge" strokeWidth={w + 3} />
            <line {...p} className="wall" strokeWidth={w} />
            {erasing && <line {...p} className="wall-hit" strokeWidth={cell * 0.5} />}
          </g>
        );
        // La puerta abierta gira sobre su bisagra
        const dx = p.x2 - p.x1;
        const dy = p.y2 - p.y1;
        const leaf = x.open ? { x1: p.x1, y1: p.y1, x2: p.x1 - dy * 0.9, y2: p.y1 + dx * 0.9 } : p;
        return (
          <g key={x.id} data-wall={x.id} data-door={x.id} className={`door ${x.open ? 'open' : ''} ${x.secret ? 'secret' : ''}`}>
            <title>{[x.open ? 'Puerta abierta' : 'Puerta cerrada', isGm && x.locked && 'con llave', isGm && x.secret && 'secreta'].filter(Boolean).join(', ')}: clic para {x.open ? 'cerrarla' : 'abrirla'}</title>
            <line {...leaf} className="wall-edge" strokeWidth={w * 1.5 + 3} />
            <line {...leaf} className="door-leaf" strokeWidth={w * 1.5} />
            {isGm && x.locked && <circle cx={(p.x1 + p.x2) / 2} cy={(p.y1 + p.y2) / 2} r={cell * 0.11} className="door-lock" />}
            <line {...p} className="wall-hit" strokeWidth={cell * 0.45} />
          </g>
        );
      })}
      {draft && <line x1={draft.x1 * cell} y1={draft.y1 * cell} x2={draft.x2 * cell} y2={draft.y2 * cell} className={draft.door ? 'door-leaf draft' : 'wall draft'} strokeWidth={w * 1.4} />}
    </svg>
  );
}

export const CellsLayer = ({ cells, cell, color, className = 'area-cells' }: { cells: [number, number][]; cell: number; color?: string; className?: string }) => (
  <svg className={className} width="100%" height="100%" style={color ? ({ ['--spell' as string]: color } as CSSProperties) : undefined} aria-hidden>
    <path d={cells.map(([x, y]) => `M${x * cell} ${y * cell}h${cell}v${cell}h${-cell}z`).join('')} />
  </svg>
);

export function PopsLayer({ pops, tokens, cell, scale }: { pops: LivePop[]; tokens: Token[]; cell: number; scale: number }) {
  return (
    <>
      {pops.map((p) => {
        const t = tokens.find((x) => x.id === p.id);
        if (!t) return null;
        return (
          <span key={p.key} className={`pop ${p.kind}`} style={{ left: (t.x + t.size / 2) * cell, top: t.y * cell, animationDelay: `${Math.max(0, p.born - Date.now())}ms`, ['--k' as string]: 1 / Math.max(0.35, scale) } as CSSProperties}>
            {p.text}
          </span>
        );
      })}
    </>
  );
}
