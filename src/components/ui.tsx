import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Character, Token } from '../../shared/types.ts';
import { monsterLook } from '../../shared/monsterLook.ts';

// ---------- Íconos (game-icons.net, CC BY 3.0) usados como máscara de color ----------

export function Icon({ name, size = 18, className, style, title }: { name: string; size?: number; className?: string; style?: CSSProperties; title?: string }) {
  const url = `url("/icons/${name}.svg")`;
  return (
    <span
      className={`icon ${className ?? ''}`}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      title={title}
      style={{ width: size, height: size, WebkitMaskImage: url, maskImage: url, ...style }}
    />
  );
}

const strip = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

const CLASS_ICONS = new Set(['barbaro', 'bardo', 'brujo', 'clerigo', 'druida', 'explorador', 'guerrero', 'hechicero', 'mago', 'monje', 'paladin', 'picaro']);

export function classIcon(className: string): string {
  const k = strip(className);
  if (k === 'artifice') return 'prop-yunque';
  return CLASS_ICONS.has(k) ? `clase-${k}` : 'pnj';
}

// Iconos propios de una criatura y, con «mon-» delante, los de cada familia
const MONSTER_ICONS = new Set([
  'kobold', 'bandido', 'guardia', 'sectario', 'rata-gigante', 'goblin', 'esqueleto', 'zombi', 'lobo', 'orco', 'hobgoblin', 'gnoll',
  'bugbear', 'lobo-terrible', 'arana-gigante', 'necrofago', 'oso-pardo', 'capitan-bandido', 'ogro', 'mimico', 'cubo-gelatinoso',
  'lechuzoso', 'minotauro', 'tumulario', 'trol', 'dragon-rojo-joven',
]);
const FAMILY_ICONS = new Set([
  'dragon', 'demonio', 'diablillo', 'angel', 'ave', 'serpiente', 'pez', 'pulpo', 'felino', 'caballo', 'caballo-alado', 'ciervo', 'jabali',
  'elefante', 'rinoceronte', 'simio', 'reptil', 'rana', 'cangrejo', 'escorpion', 'insecto', 'murcielago', 'fuego', 'agua', 'aire', 'tierra',
  'golem', 'cieno', 'planta', 'hongo', 'fantasma', 'momia', 'vampiro', 'liche', 'gigante', 'hidra', 'dinosaurio', 'licantropo', 'arpia',
  'bruja', 'gargola', 'enjambre', 'centauro', 'gusano', 'grifo', 'hada', 'sirenido', 'medusa', 'genio', 'perro', 'manto', 'tortuga', 'lagarto-humano',
]);
const LOOK_ICONS: Record<string, string> = { drow: 'capitan-bandido', mago: 'clase-mago', guerrero: 'clase-barbaro', enano: 'clase-guerrero', aldeano: 'pnj', espada: 'clase-guerrero' };

export function monsterIcon(id: string | null | undefined, name?: string): string {
  const k = monsterLook(id, name);
  if (MONSTER_ICONS.has(k)) return k;
  return FAMILY_ICONS.has(k) ? `mon-${k}` : (LOOK_ICONS[k] ?? 'monstruo');
}

export function tokenIcon(t: Pick<Token, 'kind' | 'refId' | 'prop' | 'name'>, characters: Character[]): string {
  if (t.prop) return `prop-${t.prop}`;
  if (t.kind === 'pc') return classIcon(characters.find((c) => c.id === t.refId)?.className ?? '');
  if (t.kind === 'monster') return monsterIcon(t.refId, t.name);
  if (t.kind === 'object') return 'objeto';
  return 'pnj';
}

// ---------- Piezas comunes ----------

export function Logo({ big }: { big?: boolean }) {
  return (
    <div className={`logo ${big ? 'big' : ''}`}>
      <Icon name="d20" size={big ? 54 : 24} />
      <span>ForjaMesa</span>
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
      <div className={`modal sheet-paper ${wide ? 'wide' : ''}`} role="dialog" aria-label={title}>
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
    <div className="hpbar" title={`${token.hp} de ${token.maxHp} PG`}>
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

/** Medallón: retrato si hay imagen; si no, el ícono de clase o criatura sobre el color de la ficha. */
export function Avatar({ name, color, imageUrl, icon, size = 32 }: { name: string; color: string; imageUrl?: string; icon?: string; size?: number }) {
  return (
    <div
      className="avatar"
      title={name}
      style={{ width: size, height: size, ['--c' as string]: color, backgroundImage: imageUrl ? `url("${imageUrl}")` : undefined }}
    >
      {!imageUrl && (icon ? <Icon name={icon} size={size * 0.62} /> : <span style={{ fontSize: size * 0.38 }}>{initials(name)}</span>)}
    </div>
  );
}

/** Botón que abre un cuadro chico al lado; se cierra con Esc o tocando afuera. */
export function Popover({ label, button, children }: { label: string; button: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', out, true);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', out, true);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <span className="popover" ref={ref}>
      <button className="btn small ghost" aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen(!open)}>
        {button}
      </button>
      {open && <div className="popover-box sheet-paper">{children}</div>}
    </span>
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
      aria-label={title}
      onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))}
    />
  );
}
