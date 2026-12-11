// Encuentros guardados: grupos de criaturas listos para poner en la mesa de una vez.
import { useState } from 'react';
import type { CampaignView, Encounter, Monster } from '../../shared/types.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { ask } from '../lib/dialogs.tsx';

export type Draft = Encounter;
export const emptyDraft = (): Draft => ({ id: '', name: '', items: [] });

/** Añade criaturas a un borrador, sumando si ya estaban. */
export function addTo(d: Draft, monsterId: string, count: number, hidden: boolean): Draft {
  const i = d.items.findIndex((x) => x.monsterId === monsterId && !!x.hidden === hidden);
  const items = i >= 0 ? d.items.map((x, k) => (k === i ? { ...x, count: Math.min(20, x.count + count) } : x)) : [...d.items, { monsterId, count, hidden: hidden || undefined }];
  return { ...d, items };
}

export default function Encounters({ state, dispatch, all, draft, setDraft }: { state: CampaignView; dispatch: Dispatch; all: Monster[]; draft: Draft | null; setDraft: (d: Draft | null) => void }) {
  const [open, setOpen] = useState(false);
  const list = state.encounters ?? [];
  const nameOf = (id: string) => all.find((m) => m.id === id)?.name ?? 'Criatura';
  const summary = (e: Encounter) => e.items.map((i) => `${i.count > 1 ? `${i.count} ` : ''}${nameOf(i.monsterId)}`).join(', ');
  const fromMap = () => {
    const mons = state.tokens.filter((t) => t.onMap && t.kind === 'monster' && t.refId);
    if (!mons.length) return;
    let d: Draft = { id: '', name: `Encuentro ${list.length + 1}`, items: [] };
    for (const t of mons) d = addTo(d, t.refId!, 1, t.hidden);
    setDraft(d);
    setOpen(true);
  };
  const save = async () => {
    if (draft && (await dispatch({ type: 'encounter/save', encounter: { ...draft, name: draft.name.trim() || `Encuentro ${list.length + 1}` } }))) setDraft(null);
  };
  return (
    <details className="encounters" open={open || !!draft} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>
        Encuentros guardados {list.length > 0 && <span className="pill tiny-pill">{list.length}</span>}
      </summary>
      {draft ? (
        <div className="enc-draft">
          <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Nombre del encuentro" maxLength={60} aria-label="Nombre del encuentro" />
          {draft.items.length === 0 && <p className="muted small">Elegí una criatura y pulsá «Añadir al encuentro».</p>}
          {draft.items.map((i, k) => (
            <div key={k} className="enc-item">
              <input
                className="num"
                type="number"
                min={1}
                max={20}
                value={i.count}
                aria-label={`Cantidad de ${nameOf(i.monsterId)}`}
                onChange={(e) => setDraft({ ...draft, items: draft.items.map((x, j) => (j === k ? { ...x, count: Math.max(1, Math.min(20, Number(e.target.value) || 1)) } : x)) })}
              />
              <span>{nameOf(i.monsterId)}</span>
              {i.hidden && <small className="muted">oculto</small>}
              <button className="btn tiny ghost" aria-label="Quitar" onClick={() => setDraft({ ...draft, items: draft.items.filter((_, j) => j !== k) })}>
                ✕
              </button>
            </div>
          ))}
          <div className="row gap">
            <button className="btn small primary" disabled={!draft.items.length} onClick={save}>
              Guardar
            </button>
            <button className="btn small ghost" onClick={() => setDraft(null)}>
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <div className="row gap wrap">
          <button className="btn small" onClick={() => setDraft({ ...emptyDraft(), name: `Encuentro ${list.length + 1}` })}>
            Nuevo
          </button>
          <button className="btn small ghost" onClick={fromMap} disabled={!state.tokens.some((t) => t.onMap && t.kind === 'monster')} title="Guarda las criaturas que hay ahora en el mapa">
            Guardar los del mapa
          </button>
        </div>
      )}
      {list.map((e) => (
        <div key={e.id} className="enc-row">
          <div>
            <b>{e.name}</b>
            <small className="muted">{summary(e)}</small>
          </div>
          <div className="row gap">
            <button className="btn tiny primary" onClick={() => dispatch({ type: 'encounter/place', id: e.id })} title="Las pone en el mapa, juntas, y entran al combate si ya empezó">
              A la mesa
            </button>
            <button className="btn tiny ghost" onClick={() => setDraft(structuredClone(e))}>
              Editar
            </button>
            <button className="btn tiny ghost danger" onClick={async () => (await ask(`¿Eliminar el encuentro «${e.name}»?`, { confirm: 'Eliminar', danger: true })) && dispatch({ type: 'encounter/remove', id: e.id })}>
              ✕
            </button>
          </div>
        </div>
      ))}
    </details>
  );
}
