import { useEffect, useState } from 'react';
import type { CampaignView, Note } from '../../shared/types.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { ask } from '../lib/dialogs.tsx';

export default function NotesTab({ state, dispatch }: { state: CampaignView; dispatch: Dispatch }) {
  const isGm = state.me.isGm;
  const [selectedId, setSelectedId] = useState<string | null>(state.notes[0]?.id ?? null);
  const [draft, setDraft] = useState<Note | null>(null);
  const selected = state.notes.find((n) => n.id === selectedId) ?? null;

  useEffect(() => {
    setDraft(selected ? { ...selected } : null);
  }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

  const create = async () => {
    setPending(new Set(state.notes.map((n) => n.id)));
    const n = state.notes.length + 1;
    if (!(await dispatch({ type: 'note/upsert', note: { id: '', title: `Sesión ${n}`, body: '', shared: false, updatedAt: 0 } }))) setPending(null);
  };
  const [pending, setPending] = useState<Set<string> | null>(null);
  useEffect(() => {
    if (!pending) return;
    const nuevo = state.notes.find((n) => !pending.has(n.id));
    if (nuevo) {
      setSelectedId(nuevo.id);
      setDraft({ ...nuevo });
      setPending(null);
    }
  }, [state.notes, pending]);

  const dirty = draft && selected && (draft.title !== selected.title || draft.body !== selected.body || draft.shared !== selected.shared);

  return (
    <div className="split">
      <aside className="list-pane">
        <div className="panel-head">
          <h3>Diario de campaña</h3>
          <span className="spacer" />
          {isGm && (
            <button className="btn small primary" onClick={create}>
              Nueva nota
            </button>
          )}
        </div>
        {state.description && <p className="muted small campaign-desc">{state.description}</p>}
        {state.notes.length === 0 && (
          <p className="muted small empty">{isGm ? 'Apunta resúmenes de sesión, PNJ, lugares y secretos.' : 'El DM aún no ha compartido notas.'}</p>
        )}
        {state.notes.map((n) => (
          <button key={n.id} className={`list-item ${n.id === selectedId ? 'active' : ''}`} onClick={() => setSelectedId(n.id)}>
            <span>{n.shared ? '📖' : '🔒'}</span>
            <div>
              <strong>{n.title}</strong>
              <div className="muted small">{new Date(n.updatedAt).toLocaleDateString('es')}</div>
            </div>
          </button>
        ))}
      </aside>
      <section className="detail-pane">
        {!draft ? (
          <div className="empty-detail muted">Selecciona una nota.</div>
        ) : isGm ? (
          <div className="note-editor">
            <div className="row gap">
              <input className="name-input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              <label className="check">
                <input type="checkbox" checked={draft.shared} onChange={(e) => setDraft({ ...draft, shared: e.target.checked })} /> Visible para jugadores
              </label>
            </div>
            <textarea value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} placeholder="Escribe aquí…" />
            <div className="row gap">
              <button className="btn primary" disabled={!dirty} onClick={() => dispatch({ type: 'note/upsert', note: draft })}>
                {dirty ? 'Guardar' : '✔ Guardado'}
              </button>
              <span className="spacer" />
              <button
                className="btn ghost danger"
                onClick={async () => {
                  if ((await ask('¿Eliminar esta nota?', { confirm: 'Eliminar', danger: true })) && (await dispatch({ type: 'note/delete', id: draft.id }))) {
                    setSelectedId(null);
                    setDraft(null);
                  }
                }}
              >
                Eliminar
              </button>
            </div>
          </div>
        ) : (
          <article className="note-read">
            <h2>{selected?.title}</h2>
            <div className="note-body">{selected?.body}</div>
          </article>
        )}
      </section>
    </div>
  );
}
