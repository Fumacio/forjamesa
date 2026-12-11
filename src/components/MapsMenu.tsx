// Lista de mapas de la campaña: preparar uno sin que lo vean los jugadores, o llevar al grupo.
import { useState } from 'react';
import type { CampaignView } from '../../shared/types.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { ask } from '../lib/dialogs.tsx';

export default function MapsMenu({ state, dispatch, onClose }: { state: CampaignView; dispatch: Dispatch; onClose: () => void }) {
  const list = state.mapList ?? [];
  const party = state.partyMapId;
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const add = (copy: boolean) => {
    dispatch({ type: 'maps/add', name: name.trim(), copy });
    setName('');
  };
  return (
    <div className="map-ui maps-menu sheet-paper" role="dialog" aria-label="Mapas de la campaña">
      <div className="row">
        <strong>Mapas</strong>
        <span className="spacer" />
        <button className="btn ghost tiny" onClick={onClose} aria-label="Cerrar">
          ✕
        </button>
      </div>
      <p className="muted small">«Preparar» lo abre solo para vos. «Llevar al grupo» mueve a los personajes y lo ven todos.</p>
      <ul className="maps-list">
        {list.map((m) => {
          const here = m.active;
          const players = party ? party === m.id : here;
          return (
            <li key={m.id} className={here ? 'on' : ''}>
              {editing === m.id ? (
                <form
                  className="row gap"
                  onSubmit={(e) => {
                    e.preventDefault();
                    dispatch({ type: 'maps/rename', id: m.id, name: draft });
                    setEditing(null);
                  }}
                >
                  <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={60} aria-label="Nombre del mapa" />
                  <button className="btn tiny">Guardar</button>
                </form>
              ) : (
                <div className="maps-name">
                  <b>{m.name}</b>
                  <small>
                    {m.size} · {m.creatures} fichas
                    {here && ' · lo estás viendo'}
                    {players && ' · los jugadores están acá'}
                  </small>
                </div>
              )}
              <div className="row gap wrap">
                {!here && (
                  <button className="btn tiny" onClick={() => dispatch({ type: 'maps/switch', id: m.id, bring: false })}>
                    Preparar
                  </button>
                )}
                {!players && (
                  <button className="btn tiny primary" onClick={async () => (await ask(`¿Llevar al grupo a «${m.name}»? Los personajes pasan a este mapa.`, { confirm: 'Llevar' })) && dispatch({ type: 'maps/switch', id: m.id, bring: true })}>
                    Llevar al grupo
                  </button>
                )}
                <button
                  className="btn tiny ghost"
                  onClick={() => {
                    setEditing(m.id);
                    setDraft(m.name);
                  }}
                >
                  Renombrar
                </button>
                {!here && !players && (
                  <button className="btn tiny ghost danger" onClick={async () => (await ask(`¿Eliminar el mapa «${m.name}» con sus fichas?`, { confirm: 'Eliminar', danger: true })) && dispatch({ type: 'maps/remove', id: m.id })}>
                    Eliminar
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="row gap">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre del mapa nuevo" maxLength={60} aria-label="Nombre del mapa nuevo" />
        <button className="btn small" onClick={() => add(false)}>
          Nuevo
        </button>
        <button className="btn small ghost" onClick={() => add(true)} title="Copia el mapa actual, con su suelo, paredes y atrezo">
          Copiar este
        </button>
      </div>
    </div>
  );
}
