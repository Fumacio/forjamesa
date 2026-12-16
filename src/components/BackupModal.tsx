// Copias de seguridad: descargar la campaña entera, cargar una copia como campaña nueva y volver a una copia automática.
import { API_URL } from '../lib/api';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { gmFetch } from '../lib/useCampaign.ts';
import { remember } from '../lib/session.ts';
import { ask, notify } from '../lib/dialogs.tsx';
import { Modal } from './ui.tsx';

const when = (at: number) => new Date(at).toLocaleString('es', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function BackupModal({ campaignId, name, gmKey, onClose }: { campaignId: string; name: string; gmKey: string; onClose: () => void }) {
  const nav = useNavigate();
  const [copies, setCopies] = useState<{ at: number; kb: number }[] | null>(null);
  const [busy, setBusy] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const load = () =>
    gmFetch(`${API_URL}/api/campaigns/${campaignId}/copies`, gmKey)
      .then((r) => r.json())
      .then(setCopies)
      .catch(() => setCopies([]));
  useEffect(() => {
    load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const download = async () => {
    setBusy('descargar');
    try {
      const data = await (await gmFetch(`${API_URL}/api/campaigns/${campaignId}/backup`, gmKey)).blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(data);
      a.download = `${name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'campaña'} ${new Date().toISOString().slice(0, 10)}.forjamesa.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      notify((e as Error).message);
    }
    setBusy('');
  };
  const upload = async (f: File) => {
    setBusy('cargar');
    try {
      const res = await fetch(API_URL + '/api/restore', { method: 'POST', headers: { 'content-type': 'application/json' }, body: await f.text() });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error ?? 'No se pudo cargar');
      remember({ id: out.id, gmKey: out.gmKey, name: out.name });
      onClose();
      nav(`/c/${out.id}`);
    } catch (e) {
      notify((e as Error).message);
    }
    setBusy('');
  };
  const restore = async (at: number) => {
    if (!(await ask(`¿Volver la campaña a como estaba el ${when(at)}? Lo de ahora se guarda antes como otra copia.`, { confirm: 'Volver a esa copia' }))) return;
    setBusy('restaurar');
    try {
      await gmFetch(`${API_URL}/api/campaigns/${campaignId}/copies/${at}`, gmKey, { method: 'POST' });
      onClose();
    } catch (e) {
      notify((e as Error).message);
    }
    setBusy('');
  };

  return (
    <Modal title="Copias de seguridad" onClose={onClose}>
      <p className="small">Un archivo con todo: personajes, mapas, fichas, diario, imágenes y sonidos subidos.</p>
      <div className="row gap wrap">
        <button className="btn primary" disabled={!!busy} onClick={download}>
          {busy === 'descargar' ? 'Preparando…' : 'Descargar copia'}
        </button>
        <button className="btn" disabled={!!busy} onClick={() => file.current?.click()}>
          {busy === 'cargar' ? 'Cargando…' : 'Cargar una copia…'}
        </button>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      </div>
      <p className="muted small">Cargar una copia crea una campaña nueva: esta no se toca.</p>
      <hr />
      <h4>Copias automáticas</h4>
      <p className="muted small">Se guarda una cada media hora de juego; quedan las últimas 12.</p>
      {copies === null ? (
        <p className="muted">Buscando…</p>
      ) : copies.length === 0 ? (
        <p className="muted">Todavía no hay ninguna.</p>
      ) : (
        <ul className="copies">
          {copies.map((c) => (
            <li key={c.at}>
              <span>{when(c.at)}</span>
              <small className="muted">{c.kb} KB</small>
              <button className="btn tiny" disabled={!!busy} onClick={() => restore(c.at)}>
                Volver a esta
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
