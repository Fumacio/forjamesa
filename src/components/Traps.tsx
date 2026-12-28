// Trampas en el mapa: elegir y ajustar una para colocarla, su dibujo en 2D y el menú al tocarla.
import { useState } from 'react';
import type { Ability, CampaignView, Trap } from '../../shared/types.ts';
import { ABILITY_IDS, ABILITY_LABEL, CONDITIONS } from '../../shared/rules.ts';
import { TRAP_MODELS, trapText } from '../../shared/traps.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { ask } from '../lib/dialogs.tsx';
import { Popup } from './TokenMenu.tsx';
import { Icon, Modal, NumberField } from './ui.tsx';

export type TrapModel = Omit<Trap, 'id' | 'x' | 'y'>;
const DAMAGE = ['', 'contundente', 'cortante', 'perforante', 'fuego', 'frío', 'relámpago', 'trueno', 'ácido', 'veneno', 'necrótico', 'radiante', 'psíquico', 'fuerza'];

export function TrapForm({ value: t, onChange }: { value: TrapModel; onChange: (t: TrapModel) => void }) {
  const set = (p: Partial<TrapModel>) => onChange({ ...t, ...p });
  const how = t.atk !== undefined ? 'ataque' : (t.save ?? '');
  return (
    <div className="form-grid trap-form">
      <label className="span2">
        Nombre
        <input value={t.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} />
      </label>
      <label>
        CD para notarla
        <NumberField value={t.spot} min={0} max={40} onChange={(spot) => set({ spot })} />
      </label>
      <label>
        CD para desactivarla
        <NumberField value={t.disarm} min={0} max={40} onChange={(disarm) => set({ disarm })} />
      </label>
      <label>
        Se evita con
        <select value={how} onChange={(e) => set(e.target.value === 'ataque' ? { atk: 7, save: undefined, dc: undefined } : { atk: undefined, save: (e.target.value || undefined) as Ability | undefined, dc: e.target.value ? (t.dc ?? 13) : undefined })}>
          <option value="">Nada</option>
          <option value="ataque">CA (ataca)</option>
          {ABILITY_IDS.map((a) => (
            <option key={a} value={a}>
              Salvación de {ABILITY_LABEL[a]}
            </option>
          ))}
        </select>
      </label>
      {t.atk !== undefined ? (
        <label>
          Bono de ataque
          <NumberField value={t.atk} min={0} max={20} onChange={(atk) => set({ atk })} />
        </label>
      ) : t.save ? (
        <label>
          CD
          <NumberField value={t.dc ?? 13} min={1} max={40} onChange={(dc) => set({ dc })} />
        </label>
      ) : (
        <span />
      )}
      <label>
        Daño
        <input value={t.damage ?? ''} placeholder="2d6" maxLength={12} onChange={(e) => set({ damage: e.target.value.replace(/\s/g, '') || undefined })} />
      </label>
      <label>
        Tipo
        <select value={t.damageType ?? ''} onChange={(e) => set({ damageType: e.target.value || undefined })}>
          {DAMAGE.map((d) => (
            <option key={d} value={d}>
              {d || '—'}
            </option>
          ))}
        </select>
      </label>
      <label>
        Estado
        <select value={t.condition ?? ''} onChange={(e) => set({ condition: e.target.value || undefined })}>
          <option value="">Ninguno</option>
          {['Apresado', 'Asustado', 'Aturdido', 'Cegado', 'Derribado', 'Envenenado', 'Paralizado'].filter((n) => CONDITIONS.some((c) => c.name === n)).map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label>
        Alcanza a
        <select value={t.burst ?? 0} onChange={(e) => set({ burst: Number(e.target.value) || undefined })}>
          <option value={0}>Quien la pisa</option>
          {[5, 10, 15, 20, 30].map((n) => (
            <option key={n} value={n}>
              {n} pies a la redonda
            </option>
          ))}
        </select>
      </label>
      <label>
        Tamaño
        <select value={t.size} onChange={(e) => set({ size: Number(e.target.value) })}>
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>
              {n}×{n}
            </option>
          ))}
        </select>
      </label>
      {t.save && t.damage ? (
        <label>
          Si la supera
          <select value={t.onSave ?? 'nada'} onChange={(e) => set({ onSave: e.target.value as 'mitad' | 'nada' })}>
            <option value="nada">Sin daño</option>
            <option value="mitad">Mitad de daño</option>
          </select>
        </label>
      ) : (
        <span />
      )}
      <label className="check span2">
        <input type="checkbox" checked={!!t.again} onChange={(e) => set({ again: e.target.checked || undefined })} /> Vuelve a saltar cada vez
      </label>
      <label className="span2">
        Qué cuenta la mesa al saltar
        <input value={t.note ?? ''} maxLength={200} placeholder="Opcional" onChange={(e) => set({ note: e.target.value || undefined })} />
      </label>
    </div>
  );
}

/** Pestaña del editor: elegir modelo, ajustarlo y tocar el mapa. */
export function TrapsTab({ state, trap, onTrap, active, onActive }: { state: CampaignView; trap: TrapModel; onTrap: (t: TrapModel) => void; active: boolean; onActive: (on: boolean) => void }) {
  const n = state.map.traps?.length ?? 0;
  return (
    <>
      <p className="muted small">Saltan solas cuando un personaje las pisa. Los jugadores no las ven hasta que las descubren.</p>
      <div className="me-grid props">
        {TRAP_MODELS.map((m) => (
          <button key={m.name} className={`me-card prop ${active && trap.name === m.name ? 'on' : ''}`} title={trapText(m)} onClick={() => (onTrap(m), onActive(true))}>
            <Icon name="trampa" size={26} />
            <span>{m.name}</span>
          </button>
        ))}
      </div>
      <p className="me-help">{active ? `Toca el mapa para poner: ${trap.name}.` : 'Elige una y toca el mapa para colocarla.'}</p>
      {active && (
        <details>
          <summary>Ajustar antes de colocar</summary>
          <TrapForm value={trap} onChange={onTrap} />
        </details>
      )}
      {n > 0 && <p className="muted small">{n === 1 ? 'Hay 1 trampa' : `Hay ${n} trampas`} en este mapa. Toca una para editarla.</p>}
    </>
  );
}

export function TrapsLayer({ traps, cell }: { traps: Trap[]; cell: number }) {
  return (
    <>
      {traps.map((t) => (
        <button
          key={t.id}
          data-trap={t.id}
          className={`trap ${t.seen ? 'seen' : ''} ${t.spent ? 'spent' : ''}`}
          style={{ left: t.x * cell, top: t.y * cell, width: t.size * cell, height: t.size * cell }}
          aria-label={`Trampa: ${t.name}${t.spent ? ' (ya no funciona)' : ''}`}
        >
          <Icon name="trampa" size={Math.min(t.size, 2) * cell * 0.5} />
        </button>
      ))}
    </>
  );
}

export function TrapMenu({ trap: t, isGm, x, y, dispatch, onClose }: { trap: Trap; isGm: boolean; x: number; y: number; dispatch: Dispatch; onClose: () => void }) {
  const [edit, setEdit] = useState<TrapModel | null>(null);
  const item = (label: string, f: () => unknown, danger = false) => (
    <button role="menuitem" className={danger ? 'danger' : undefined} onClick={() => (f(), onClose())}>
      {label}
    </button>
  );
  const set = (patch: Partial<Trap>) => dispatch({ type: 'traps/update', id: t.id, patch });
  if (edit)
    return (
      <Modal title={`Editar trampa: ${t.name}`} onClose={onClose}>
        <TrapForm value={edit} onChange={setEdit} />
        <div className="row gap trap-foot">
          <span className="spacer" />
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="btn primary"
            onClick={() => {
              // Lo vaciado viaja como vacío, no como «sin cambios»
              const clean = Object.fromEntries(Object.entries({ atk: null, save: null, dc: null, damage: '', damageType: '', condition: '', burst: 0, rounds: 0, note: '', again: false, ...edit }).filter(([k, v]) => !(k === 'atk' && v == null)).map(([k, v]) => [k, v ?? '']));
              dispatch({ type: 'traps/update', id: t.id, patch: clean as Partial<Trap> });
              onClose();
            }}
          >
            Guardar
          </button>
        </div>
      </Modal>
    );
  return (
    <Popup {...{ x, y, onClose }} label={`Trampa: ${t.name}`}>
      <div className="ctx-head">{t.name}</div>
      {isGm && <p className="ctx-note">{trapText(t)}</p>}
      {t.spent ? <p className="ctx-note">Ya no funciona.</p> : item(isGm ? 'Desactivar con el personaje de al lado' : 'Desactivar', () => dispatch({ type: 'trap/disarm', id: t.id }))}
      {isGm && (
        <>
          {!t.spent && item('Hacerla saltar', () => dispatch({ type: 'trap/trigger', id: t.id }))}
          {t.spent && item('Volver a armarla', () => set({ spent: false, seen: false }))}
          {item(t.seen ? 'Ocultarla a los jugadores' : 'Mostrarla a los jugadores', () => set({ seen: !t.seen }))}
          <button role="menuitem" onClick={() => setEdit(t)}>
            Editar…
          </button>
          {item('Borrar', async () => (await ask(`¿Borrar la trampa «${t.name}»?`, { confirm: 'Borrar', danger: true })) && dispatch({ type: 'traps/remove', id: t.id }), true)}
        </>
      )}
    </Popup>
  );
}
