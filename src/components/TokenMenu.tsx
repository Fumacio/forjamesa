// Menú de clic derecho sobre una ficha o una puerta, y barra para varias fichas a la vez.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { CampaignView, Token, Wall } from '../../shared/types.ts';
import { CONDITIONS } from '../../shared/rules.ts';
import { isLamp, lightOf } from '../../shared/traps.ts';
import { ask } from '../lib/dialogs.tsx';
import type { Dispatch } from '../lib/useCampaign.ts';
import { Icon } from './ui.tsx';

/** Ventanita en la posición del ratón, sin salirse de la pantalla. Se cierra con Escape o al hacer clic fuera. */
export function Popup({ x, y, onClose, children, label }: { x: number; y: number; onClose: () => void; children: ReactNode; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y });
  useLayoutEffect(() => {
    const r = ref.current!.getBoundingClientRect();
    setPos({ x: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)), y: Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) });
  }, [x, y]);
  useEffect(() => {
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('pointerdown', onDown, { capture: true });
    window.addEventListener('keydown', onKey, { capture: true });
    return () => {
      window.removeEventListener('pointerdown', onDown, { capture: true });
      window.removeEventListener('keydown', onKey, { capture: true });
    };
  }, [onClose]);
  return (
    <div ref={ref} className="ctx-menu sheet-paper" role="menu" aria-label={label} style={{ left: pos.x, top: pos.y }} onContextMenu={(e) => e.preventDefault()}>
      {children}
    </div>
  );
}

const COMMON = ['Derribado', 'Agarrado', 'Apresado', 'Asustado', 'Aturdido', 'Cegado', 'Envenenado', 'Hechizado', 'Inconsciente', 'Invisible', 'Paralizado', 'Concentración'];
const LIGHTS: [string, number][] = [['Sin luz', 0], ['Vela (5 pies)', 5], ['Antorcha (20 pies)', 20], ['Farol (30 pies)', 30]];

/** Campo para restar o sumar PG con un número. */
function HpField({ onApply, autoFocus }: { onApply: (n: number) => void; autoFocus?: boolean }) {
  const [v, setV] = useState('');
  const n = Math.abs(parseInt(v, 10)) || 0;
  return (
    <form
      className="ctx-hp"
      onSubmit={(e) => {
        e.preventDefault();
        if (n) onApply(n);
      }}
    >
      <input className="num" inputMode="numeric" value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="PG" aria-label="Cantidad de PG" autoFocus={autoFocus} />
      <button className="btn small danger" disabled={!n}>
        Daño
      </button>
      <button type="button" className="btn small heal" disabled={!n} onClick={() => onApply(-n)}>
        Curar
      </button>
    </form>
  );
}

export function TokenMenu({ state, token: t, x, y, dispatch, onClose, onOpen, onCenter }: {
  state: CampaignView;
  token: Token;
  x: number;
  y: number;
  dispatch: Dispatch;
  onClose: () => void;
  onOpen: () => void;
  onCenter: () => void;
}) {
  const isGm = state.me.isGm;
  const [sub, setSub] = useState<'estados' | 'luz' | null>(null);
  const run = (f: () => unknown) => () => {
    f();
    onClose();
  };
  const update = (patch: Partial<Token>) => dispatch({ type: 'token/update', id: t.id, patch });
  const toggle = (name: string) => {
    const has = t.conditions.includes(name);
    const { [name]: _, ...condRounds } = t.condRounds ?? {};
    update({ conditions: has ? t.conditions.filter((c) => c !== name) : [...t.conditions, name], condRounds });
  };
  return (
    <Popup {...{ x, y, onClose }} label={t.name}>
      <div className="ctx-head">{t.name}</div>
      {!t.prop && <HpField autoFocus onApply={(n) => run(() => dispatch({ type: 'token/damage', id: t.id, amount: n }))()} />}
      {!t.prop && (
        <>
          <button role="menuitem" onClick={run(onOpen)}>
            Ver sus controles
          </button>
          <button role="menuitem" aria-expanded={sub === 'estados'} onClick={() => setSub(sub === 'estados' ? null : 'estados')}>
            Estados <i>{sub === 'estados' ? '▾' : '▸'}</i>
          </button>
          {sub === 'estados' && (
            <div className="ctx-grid">
              {COMMON.map((c) => (
                <button key={c} className={t.conditions.includes(c) ? 'on' : ''} aria-pressed={t.conditions.includes(c)} onClick={() => toggle(c)} title={CONDITIONS.find((k) => k.name === c)?.desc}>
                  {CONDITIONS.find((k) => k.name === c)?.icon} {c}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      <button role="menuitem" aria-expanded={sub === 'luz'} onClick={() => setSub(sub === 'luz' ? null : 'luz')}>
        Luz{lightOf(t) ? `: ${lightOf(t)} pies` : isLamp(t) ? ': apagada' : ''} <i>{sub === 'luz' ? '▾' : '▸'}</i>
      </button>
      {sub === 'luz' && (
        <div className="ctx-grid">
          {LIGHTS.map(([label, n]) => (
            <button key={n} className={lightOf(t) === n ? 'on' : ''} onClick={run(() => update({ light: n }))}>
              {label}
            </button>
          ))}
        </div>
      )}
      <button role="menuitem" onClick={run(onCenter)}>
        Centrar la vista
      </button>
      <button role="menuitem" onClick={() => update({ rotation: ((t.rotation ?? 0) + 1) % 4 })}>
        Girar
      </button>
      {isGm && (
        <>
          {t.kind !== 'pc' && (
            <button role="menuitem" onClick={run(() => dispatch({ type: 'token/duplicate', id: t.id }))}>
              Duplicar
            </button>
          )}
          <button role="menuitem" onClick={run(() => update({ hidden: !t.hidden }))}>
            {t.hidden ? 'Mostrar a los jugadores' : 'Ocultar a los jugadores'}
          </button>
          {!t.prop && (
            <button role="menuitem" onClick={run(() => update({ inCombat: !t.inCombat, initiative: null }))}>
              {t.inCombat ? 'Sacar del combate' : 'Meter en el combate'}
            </button>
          )}
          {!t.prop && state.combat.active && t.inCombat && state.combat.turnTokenId !== t.id && (
            <button role="menuitem" onClick={run(() => dispatch({ type: 'turn/spend', tokenId: t.id, what: 'reaction', used: !t.turn?.reaction }))}>
              {t.turn?.reaction ? 'Devolver la reacción' : 'Gastar la reacción'}
            </button>
          )}
          <button role="menuitem" className="danger" onClick={run(() => dispatch({ type: 'token/remove', id: t.id }))} title="Se puede deshacer con Ctrl+Z">
            Quitar de la mesa
          </button>
        </>
      )}
    </Popup>
  );
}

export function DoorMenu({ wall: w, isGm, x, y, dispatch, onClose }: { wall: Wall; isGm: boolean; x: number; y: number; dispatch: Dispatch; onClose: () => void }) {
  const item = (label: string, f: () => unknown) => (
    <button
      role="menuitem"
      onClick={() => {
        f();
        onClose();
      }}
    >
      {label}
    </button>
  );
  const set = (patch: Partial<Wall>) => dispatch({ type: 'walls/update', id: w.id, patch });
  if (!isGm)
    return (
      <Popup {...{ x, y, onClose }} label="Puerta cerrada con llave">
        <div className="ctx-head">Cerrada con llave</div>
        {item('Usar una ganzúa (Destreza)', () => dispatch({ type: 'door/force', id: w.id, how: 'ganzua' }))}
        {item('Echarla abajo (Atletismo)', () => dispatch({ type: 'door/force', id: w.id, how: 'fuerza' }))}
      </Popup>
    );
  return (
    <Popup {...{ x, y, onClose }} label={w.door ? 'Puerta' : 'Pared'}>
      <div className="ctx-head">{w.door ? 'Puerta' : 'Pared'}</div>
      {w.door && item(w.open ? 'Cerrar' : 'Abrir', () => dispatch({ type: 'door/toggle', id: w.id }))}
      {w.door && item(w.locked ? 'Quitarle la llave' : 'Cerrar con llave', () => set({ locked: !w.locked }))}
      {w.door && (w.locked || w.secret) && (
        <div className="ctx-grid" role="group" aria-label="Dificultad de la puerta">
          {[10, 13, 15, 18, 20, 25].map((n) => (
            <button key={n} className={(w.dc ?? 15) === n ? 'on' : ''} aria-pressed={(w.dc ?? 15) === n} onClick={() => set({ dc: n })}>
              CD {n}
            </button>
          ))}
        </div>
      )}
      {w.door && item(w.secret ? 'Que la vean los jugadores' : 'Hacerla secreta (parece pared)', () => set({ secret: !w.secret }))}
      {item(w.door ? 'Convertir en pared' : 'Convertir en puerta', () => set({ door: !w.door, open: false, locked: false, secret: false }))}
      {item('Borrar', () => dispatch({ type: 'walls/remove', id: w.id }))}
    </Popup>
  );
}

/** Barra para actuar sobre varias fichas seleccionadas. */
export function GroupBar({ tokens, dispatch, onClear }: { tokens: Token[]; dispatch: Dispatch; onClear: () => void }) {
  const ids = tokens.map((t) => t.id);
  const bulk = (op: 'damage' | 'hide' | 'show' | 'combat' | 'nocombat' | 'condition' | 'remove', extra: { amount?: number; condition?: string } = {}) => dispatch({ type: 'tokens/bulk', ids, op, ...extra });
  const creatures = tokens.filter((t) => !t.prop);
  const hidden = tokens.every((t) => t.hidden);
  const inCombat = creatures.length > 0 && creatures.every((t) => t.inCombat);
  return (
    <div className="map-ui token-float group-bar">
      <div className="row">
        <strong>{tokens.length} fichas</strong>
        <span className="spacer" />
        <button className="btn ghost tiny" onClick={onClear} title="Soltar la selección (Esc)">
          ✕
        </button>
      </div>
      <p className="muted small">{tokens.slice(0, 6).map((t) => t.name).join(', ')}{tokens.length > 6 ? ` y ${tokens.length - 6} más` : ''}. Arrastra una para moverlas juntas.</p>
      {creatures.length > 0 && <HpField onApply={(amount) => bulk('damage', { amount })} />}
      <div className="row gap wrap">
        <button className="btn small" onClick={() => bulk(hidden ? 'show' : 'hide')}>
          <Icon name="oculto" size={14} /> {hidden ? 'Mostrar' : 'Ocultar'}
        </button>
        {creatures.length > 0 && (
          <>
            <button className="btn small" onClick={() => bulk(inCombat ? 'nocombat' : 'combat')}>
              {inCombat ? 'Sacar del combate' : 'Al combate'}
            </button>
            <select value="" onChange={(e) => e.target.value && bulk('condition', { condition: e.target.value })} aria-label="Poner o quitar un estado a todas">
              <option value="">Estado…</option>
              {COMMON.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </>
        )}
        <button
          className="btn small danger ghost"
          onClick={async () => {
            if (tokens.length > 3 && !(await ask(`¿Quitar ${tokens.length} fichas de la mesa?`, { confirm: 'Quitar', danger: true }))) return;
            await bulk('remove');
            onClear();
          }}
        >
          Quitar
        </button>
      </div>
    </div>
  );
}
