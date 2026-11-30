import { useEffect, type ReactNode } from 'react';
import type { Token } from '../../shared/types.ts';

export function Logo({ big }: { big?: boolean }) {
  return (
    <div className={`logo ${big ? 'big' : ''}`}>
      <svg viewBox="0 0 64 64" aria-hidden>
        <polygon points="32,3 58,18 58,46 32,61 6,46 6,18" fill="#1b1430" stroke="currentColor" strokeWidth="4" />
        <polygon points="32,14 48,40 16,40" fill="none" stroke="currentColor" strokeWidth="3" />
      </svg>
      <span>
        Forja<b>Mesa</b>
      </span>
    </div>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-label={title}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="btn ghost small" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

const BUCKET_LABEL = ['Caído', 'Crítico', 'Malherido', 'Herido', 'Ileso'];

/** Barra de PG. Si maxHp es -1 (vista de jugador de un enemigo) muestra el estado aproximado. */
export function HpBar({ token }: { token: Pick<Token, 'hp' | 'maxHp' | 'tempHp'> }) {
  if (token.maxHp < 0) {
    const b = Math.max(0, Math.min(4, token.hp));
    return (
      <div className="hpbar" title={BUCKET_LABEL[b]}>
        <div className={`fill b${b}`} style={{ width: `${(b / 4) * 100}%` }} />
        <span>{BUCKET_LABEL[b]}</span>
      </div>
    );
  }
  const pct = Math.max(0, Math.min(1, token.hp / Math.max(1, token.maxHp)));
  const b = token.hp <= 0 ? 0 : pct <= 0.25 ? 1 : pct <= 0.5 ? 2 : pct < 1 ? 3 : 4;
  return (
    <div className="hpbar" title={`${token.hp}/${token.maxHp} PG`}>
      <div className={`fill b${b}`} style={{ width: `${pct * 100}%` }} />
      <span>
        {token.hp}/{token.maxHp}
        {token.tempHp > 0 && <em> +{token.tempHp}</em>}
      </span>
    </div>
  );
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}

export function Avatar({ name, color, imageUrl, size = 32 }: { name: string; color: string; imageUrl?: string; size?: number }) {
  return (
    <div
      className="avatar"
      style={{ width: size, height: size, borderColor: color, background: imageUrl ? `center/cover url("${imageUrl}")` : color + '33', fontSize: size * 0.38 }}
    >
      {!imageUrl && initials(name)}
    </div>
  );
}

export function NumberField({
  value,
  onChange,
  min,
  max,
  className,
  title,
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  className?: string;
  title?: string;
}) {
  return (
    <input
      type="number"
      className={`num ${className ?? ''}`}
      value={Number.isFinite(value) ? value : ''}
      min={min}
      max={max}
      title={title}
      onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))}
    />
  );
}
