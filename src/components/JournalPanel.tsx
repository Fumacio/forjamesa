import { useEffect, useRef, useState } from 'react';
import type { CampaignView } from '../../shared/types.ts';
import type { Dispatch } from '../lib/useCampaign.ts';

/** Diario de la campaña: un único documento que el DM escribe directamente y se guarda solo. */
export default function JournalPanel({ state, dispatch }: { state: CampaignView; dispatch: Dispatch }) {
  const isGm = state.me.isGm;
  const journal = state.journal ?? { text: '', shared: false, updatedAt: 0 };
  const [text, setText] = useState(journal.text);
  const [status, setStatus] = useState<'saved' | 'saving'>('saved');
  const dirty = useRef(false);
  const timer = useRef<number>();
  const areaRef = useRef<HTMLTextAreaElement>(null);

  // Cambios llegados del servidor (otro dispositivo) cuando no se está escribiendo
  useEffect(() => {
    if (!dirty.current) setText(journal.text);
  }, [journal.text]);

  // Al abrir el diario se puede escribir directamente
  useEffect(() => {
    if (!isGm) return;
    const el = areaRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [isGm]);

  const save = async (value: string) => {
    await dispatch({ type: 'journal/update', text: value });
    dirty.current = false;
    setStatus('saved');
  };

  const onChange = (value: string) => {
    setText(value);
    dirty.current = true;
    setStatus('saving');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => save(value), 600);
  };

  // Guarda lo pendiente al cerrar el panel
  useEffect(
    () => () => {
      if (dirty.current) {
        window.clearTimeout(timer.current);
        dispatch({ type: 'journal/update', text: areaRef.current?.value ?? '' });
      }
    },
    [dispatch],
  );

  if (!isGm) {
    return (
      <div className="journal">
        {journal.shared && journal.text ? (
          <article className="journal-read">{journal.text}</article>
        ) : (
          <p className="empty-detail muted">El DM todavía no ha compartido el diario.</p>
        )}
      </div>
    );
  }

  return (
    <div className="journal">
      <div className="journal-bar">
        <label className="check">
          <input type="checkbox" checked={journal.shared} onChange={(e) => dispatch({ type: 'journal/update', shared: e.target.checked })} /> Visible para
          los jugadores
        </label>
        <span className="spacer" />
        <span className="muted small" aria-live="polite">
          {status === 'saving' ? 'Guardando…' : '✔ Guardado'}
        </span>
      </div>
      {state.description && <p className="muted small campaign-desc">{state.description}</p>}
      <textarea
        ref={areaRef}
        className="journal-text"
        value={text}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Escribe aquí: resúmenes de sesión, PNJ, lugares, secretos, ideas para la próxima partida…"
        aria-label="Diario de la campaña"
        spellCheck
      />
    </div>
  );
}
