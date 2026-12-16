// Ventanita de sonido: el DM elige ambientes y música para todos; cada uno ajusta su volumen.
import { API_URL } from '../lib/api';
import { useEffect, useRef, useState } from 'react';
import type { CampaignView } from '../../shared/types.ts';
import { gmFetch, type Dispatch } from '../lib/useCampaign.ts';
import { PRESETS, readPrefs, savePrefs, syncAmbience } from '../lib/ambience.ts';
import { ask, notify } from '../lib/dialogs.tsx';

/** Hace sonar lo que toca. Va montado siempre, aunque la ventanita esté cerrada. */
export function useAmbience(state: CampaignView | null) {
  const [prefs, setPrefs] = useState(readPrefs);
  const tracks = state?.ambience?.tracks ?? [];
  const key = JSON.stringify(tracks) + JSON.stringify(state?.sounds?.map((s) => s.id));
  useEffect(() => {
    syncAmbience(tracks, state?.sounds ?? [], prefs);
  }, [key, prefs.volume, prefs.muted]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => syncAmbience([], [], prefs), []); // eslint-disable-line react-hooks/exhaustive-deps
  const update = (p: Partial<typeof prefs>) =>
    setPrefs((cur) => {
      const n = { ...cur, ...p };
      savePrefs(n);
      return n;
    });
  return { prefs, update, playing: tracks.length > 0 };
}

export default function AmbiencePanel({ state, dispatch, campaignId, gmKey, prefs, update, onClose }: {
  state: CampaignView;
  dispatch: Dispatch;
  campaignId: string;
  gmKey?: string;
  prefs: { volume: number; muted: boolean };
  update: (p: Partial<{ volume: number; muted: boolean }>) => void;
  onClose: () => void;
}) {
  const isGm = state.me.isGm;
  const tracks = state.ambience?.tracks ?? [];
  const sounds = state.sounds ?? [];
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // Se cierra con Escape o con un clic fuera
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const onDown = (e: PointerEvent) => !box.current?.parentElement?.contains(e.target as Node) && onClose();
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [onClose]);
  const vol = (id: string) => tracks.find((t) => t.id === id)?.volume;
  const set = (list: { id: string; volume: number }[]) => dispatch({ type: 'sound/set', tracks: list });
  const toggle = (id: string) => set(vol(id) === undefined ? [...tracks, { id, volume: 0.6 }].slice(-6) : tracks.filter((t) => t.id !== id));
  const level = (id: string, v: number) => set(tracks.map((t) => (t.id === id ? { ...t, volume: v } : t)));
  const upload = async (f: File) => {
    if (!gmKey) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', f);
      const { url } = await (await gmFetch(`${API_URL}/api/campaigns/${campaignId}/audio`, gmKey, { method: 'POST', body: fd })).json();
      await dispatch({ type: 'sound/add', name: f.name.replace(/\.[^.]+$/, ''), url });
    } catch (e) {
      notify((e as Error).message);
    }
    setBusy(false);
  };
  const row = (id: string, label: string, extra?: React.ReactNode) => {
    const v = vol(id);
    if (!isGm && v === undefined) return null;
    return (
      <li key={id} className={v !== undefined ? 'on' : ''}>
        {isGm ? (
          <button className="amb-toggle" aria-pressed={v !== undefined} onClick={() => toggle(id)}>
            {label}
          </button>
        ) : (
          <span className="amb-toggle">{label}</span>
        )}
        {isGm && v !== undefined && <input type="range" min={0} max={1} step={0.05} value={v} onChange={(e) => level(id, Number(e.target.value))} aria-label={`Volumen de ${label}`} />}
        {extra}
      </li>
    );
  };
  return (
    <div ref={box} className="ambience sheet-paper" role="dialog" aria-label="Sonido de ambiente">
      <div className="row">
        <strong>Sonido de ambiente</strong>
        <span className="spacer" />
        <button className="btn ghost tiny" onClick={onClose} aria-label="Cerrar">
          ✕
        </button>
      </div>
      <label className="amb-mine">
        <span>Tu volumen</span>
        <input type="range" min={0} max={1} step={0.05} value={prefs.volume} onChange={(e) => update({ volume: Number(e.target.value), muted: false })} aria-label="Tu volumen" />
        <button className="btn tiny" onClick={() => update({ muted: !prefs.muted })}>
          {prefs.muted ? 'Activar' : 'Silenciar'}
        </button>
      </label>
      {!isGm && !tracks.length && <p className="muted small">Ahora no suena nada.</p>}
      {isGm && <p className="muted small">Lo que actives lo oyen todos. Puedes mezclar hasta 6.</p>}
      <ul className="amb-list">
        {PRESETS.map((p) => row(p.id, `${p.icon} ${p.name}`))}
        {sounds.map((s) =>
          row(
            s.id,
            `♪ ${s.name}`,
            isGm && (
              <button className="btn tiny ghost" aria-label={`Borrar ${s.name}`} onClick={async () => (await ask(`¿Borrar «${s.name}» de la lista?`, { confirm: 'Borrar', danger: true })) && dispatch({ type: 'sound/remove', id: s.id })}>
                ✕
              </button>
            ),
          ),
        )}
      </ul>
      {isGm && (
        <div className="row gap">
          {tracks.length > 0 && (
            <button className="btn small ghost" onClick={() => set([])}>
              Parar todo
            </button>
          )}
          <span className="spacer" />
          <button className="btn small" disabled={busy || !gmKey} onClick={() => file.current?.click()}>
            {busy ? 'Subiendo…' : 'Subir música…'}
          </button>
          <input ref={file} type="file" accept="audio/mpeg,audio/ogg,audio/mp4,audio/x-m4a,audio/wav,.mp3,.ogg,.m4a,.wav" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        </div>
      )}
    </div>
  );
}
