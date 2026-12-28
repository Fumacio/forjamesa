// Ficha y regla del mapa en 2D.
import type { Token } from '../../shared/types.ts';
import { CONDITIONS } from '../../shared/rules.ts';
import { Icon } from './ui.tsx';

export default function TokenView({
  t,
  cell,
  x,
  y,
  icon,
  isTurn,
  selected,
  dragging,
  moved,
  left,
  aim,
  multi,
}: {
  t: Token;
  cell: number;
  x: number;
  y: number;
  icon: string;
  isTurn: boolean;
  selected: boolean;
  dragging: boolean;
  moved: number;
  left: number | null; // pies que le quedan; null = sin límite
  aim?: 'ok' | 'no' | 'picked' | null;
  multi?: boolean;
}) {
  const px = cell * t.size;
  const down = t.hp === 0;
  const number = /\s(\d+)$/.exec(t.name)?.[1];
  if (t.prop) {
    return (
      <div
        data-token={t.id}
        className={`token prop ${selected ? 'selected' : ''} ${dragging ? 'dragging' : ''} ${t.hidden ? 'hidden-token' : ''}`}
        style={{ left: x * cell, top: y * cell, width: px, height: px }}
        title={t.name}
      >
        <Icon name={icon} size={px * 0.86} style={{ transform: `rotate(${(t.rotation ?? 0) * 90}deg)` }} />
        <div className="token-name">{t.name}</div>
      </div>
    );
  }
  return (
    <div
      data-token={t.id}
      className={`token kind-${t.kind} ${isTurn ? 'turn' : ''} ${selected ? 'selected' : ''} ${dragging ? 'dragging' : ''} ${down ? 'down' : ''} ${t.hidden ? 'hidden-token' : ''} ${aim ? `aim-${aim}` : ''} ${multi ? 'multi' : ''}`}
      style={{ left: x * cell, top: y * cell, width: px, height: px, ['--c' as string]: t.color }}
      title={t.name}
    >
      <div className="token-face" style={t.imageUrl ? { backgroundImage: `url("${t.imageUrl}")` } : undefined}>
        {!t.imageUrl && <Icon name={icon} size={px * 0.58} />}
      </div>
      {number && <span className="token-num">{number}</span>}
      {dragging && moved > 0 && (
        <span className={`token-moved ${left !== null && moved > left ? 'over' : ''}`}>
          {left !== null ? `${moved} de ${left} pies` : `${moved} pies · ${(moved * 0.3).toLocaleString('es', { maximumFractionDigits: 1 })} m`}
        </span>
      )}
      {t.conditions.length > 0 && (
        <div className="token-conds">
          {t.conditions.slice(0, 4).map((c) => (
            <span key={c}>{CONDITIONS.find((x) => x.name === c)?.icon ?? '•'}</span>
          ))}
        </div>
      )}
      {t.maxHp > 0 && (
        <div className="token-hp">
          <div style={{ width: `${Math.max(0, Math.min(1, t.hp / t.maxHp)) * 100}%` }} />
        </div>
      )}
      <div className="token-name">{t.name}</div>
    </div>
  );
}

export function RulerView({ r, cell, feet }: { r: { from: [number, number]; to: [number, number] }; cell: number; feet: number }) {
  const [x1, y1] = r.from.map((v) => (v + 0.5) * cell);
  const [x2, y2] = r.to.map((v) => (v + 0.5) * cell);
  const squares = Math.max(Math.abs(r.to[0] - r.from[0]), Math.abs(r.to[1] - r.from[1]));
  const ft = squares * feet;
  const m = (ft * 0.3).toLocaleString('es', { maximumFractionDigits: 1 });
  return (
    <svg className="ruler" width="100%" height="100%">
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      <circle cx={x1} cy={y1} r={6} />
      <circle cx={x2} cy={y2} r={6} />
      <g transform={`translate(${x2 + 12}, ${y2 - 12})`}>
        <rect x={0} y={-22} width={150} height={30} rx={6} />
        <text x={10} y={-2}>
          {ft} pies · {m} m · {squares} □
        </text>
      </g>
    </svg>
  );
}
