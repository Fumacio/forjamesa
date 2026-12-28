// Ventana que aparece cuando alguien puede usar su reacción: la mesa espera a que decida.
import { useEffect, useState, type CSSProperties } from 'react';
import type { CampaignView } from '../../shared/types.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { chime } from '../lib/turnAlert.ts';
import { Avatar, classIcon, tokenIcon } from './ui.tsx';
import { CostMark } from './TurnTrack.tsx';

export default function ReactionPrompt({ state, dispatch, sound }: { state: CampaignView; dispatch: Dispatch; sound: boolean }) {
  const ask = state.ask;
  const [left, setLeft] = useState(0);
  const [keep, setKeep] = useState(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false); // el DM decide por un jugador ausente
  const id = ask?.id;
  useEffect(() => {
    if (!ask) return;
    setKeep(false);
    setBusy(false);
    setOpen(false);
    if (ask.mine && sound) chime();
    const end = Date.now() + ask.seconds * 1000;
    const tick = () => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    tick();
    const iv = window.setInterval(tick, 250);
    return () => window.clearInterval(iv);
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ask) return null;

  if (!ask.options || (!ask.mine && !open))
    return (
      <div className="react-wait" role="status">
        <CostMark cost="reaccion" />
        <span>
          Esperando la reacción de <b>{ask.name}</b>
        </span>
        <span className="react-secs">{left} s</span>
        {ask.options && (
          <button className="btn tiny" onClick={() => setOpen(true)}>
            Decidir por {ask.name}
          </button>
        )}
      </div>
    );

  const token = state.tokens.find((t) => t.id === ask.tokenId);
  const character = token?.kind === 'pc' ? state.characters.find((c) => c.id === token.refId) : undefined;
  const single = ask.options.length === 1;
  const answer = async (option: string | null, auto?: 'siempre' | 'nunca') => {
    if (busy) return;
    setBusy(true);
    await dispatch({ type: 'reaction/answer', id: ask.id, option, auto });
    setBusy(false);
  };
  return (
    <div key={ask.id} className="react-card sheet-paper" role="alertdialog" aria-label={ask.title} style={{ ['--secs' as string]: `${ask.seconds}s` } as CSSProperties}>
      <div className="react-head">
        <Avatar name={ask.name} color={ask.color} imageUrl={character?.imageUrl || token?.imageUrl} icon={character ? classIcon(character.className) : token && tokenIcon(token, state.characters)} size={46} />
        <div>
          <small>
            <CostMark cost="reaccion" /> {ask.free ? 'Decisión' : 'Reacción'} de {ask.name}
          </small>
          <strong>{ask.title}</strong>
          <p>{ask.text}</p>
        </div>
      </div>
      <div className="react-options">
        {ask.options.map((o) => (
          <button key={o.id} className="react-option" disabled={busy} onClick={() => answer(o.id, keep && single ? 'siempre' : undefined)}>
            <b>{o.name}</b>
            <span>{o.text}</span>
          </button>
        ))}
      </div>
      <div className="react-foot">
        <label className="check" title="Lo puedes cambiar después en «Más acciones»">
          <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
          <span>{single ? 'Hacer siempre lo mismo' : 'Si digo que no, no preguntar más'}</span>
        </label>
        <span className="spacer" />
        <span className="react-secs">{left} s</span>
        <button className="btn" disabled={busy} onClick={() => answer(null, keep ? 'nunca' : undefined)}>
          No usar
        </button>
      </div>
      <i className="react-time" aria-hidden />
    </div>
  );
}
