import { useState } from 'react';
import type { CampaignView, MapState } from '../../shared/types.ts';
import { PROPS } from '../../shared/props.ts';
import { SCENES, TERRAINS, terrainUrl, type TerrainCategory } from '../../shared/terrains.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { uploadImage } from '../lib/useCampaign.ts';
import { Icon, NumberField } from './ui.tsx';

type Tab = 'terrenos' | 'escenas' | 'atrezo' | 'ajustes';

/** Panel lateral del DM para el mapa: terrenos, escenas preajustadas, atrezo y medidas. */
export default function MapEditor({
  state,
  dispatch,
  campaignId,
  onPlaceProp,
  onClose,
}: {
  state: CampaignView;
  dispatch: Dispatch;
  campaignId: string;
  onPlaceProp: (id: string) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>('terrenos');
  const tabs: { id: Tab; label: string }[] = [
    { id: 'terrenos', label: 'Terrenos' },
    { id: 'escenas', label: 'Escenas' },
    { id: 'atrezo', label: 'Atrezo' },
    { id: 'ajustes', label: 'Ajustes' },
  ];
  return (
    <aside className="map-ui map-editor sheet-paper" aria-label="Editor de mapas">
      <div className="me-head">
        <h3>Editor de mapas</h3>
        <button className="btn ghost small" onClick={onClose} aria-label="Cerrar el editor">
          ✕
        </button>
      </div>
      <div className="me-tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="me-body">
        {tab === 'terrenos' && <TerrainTab state={state} dispatch={dispatch} campaignId={campaignId} />}
        {tab === 'escenas' && <ScenesTab state={state} dispatch={dispatch} />}
        {tab === 'atrezo' && <PropsTab state={state} dispatch={dispatch} onPlace={onPlaceProp} />}
        {tab === 'ajustes' && <SettingsTab state={state} dispatch={dispatch} />}
      </div>
    </aside>
  );
}

function Chips<T extends string>({ values, value, onChange }: { values: T[]; value: T | 'Todo'; onChange: (v: T | 'Todo') => void }) {
  return (
    <div className="chips">
      {(['Todo', ...values] as (T | 'Todo')[]).map((v) => (
        <button key={v} className={value === v ? 'on' : ''} onClick={() => onChange(v)} aria-pressed={value === v}>
          {v}
        </button>
      ))}
    </div>
  );
}

function TerrainTab({ state, dispatch, campaignId }: { state: CampaignView; dispatch: Dispatch; campaignId: string }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<TerrainCategory | 'Todo'>('Todo');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const cats: TerrainCategory[] = ['Interiores', 'Mazmorras', 'Naturaleza', 'Agua y frío'];
  const list = TERRAINS.filter((t) => (cat === 'Todo' || t.category === cat) && t.name.toLowerCase().includes(q.toLowerCase()));

  const onFile = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    setErr(null);
    try {
      const url = await uploadImage(campaignId, f);
      const img = new Image();
      img.onload = () => {
        const cols = Math.min(120, Math.max(5, Math.round(img.width / 70)));
        const rows = Math.min(120, Math.max(5, Math.round((cols * img.height) / img.width)));
        dispatch({ type: 'map/update', patch: { background: url, bgTile: 0, cols, rows } });
      };
      img.src = url;
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <input className="me-search" placeholder="Buscar terrenos…" value={q} onChange={(e) => setQ(e.target.value)} />
      <Chips values={cats} value={cat} onChange={setCat} />
      <div className="me-grid">
        {list.map((t) => {
          const url = terrainUrl(t.id);
          const on = state.map.background === url;
          return (
            <button key={t.id} className={`me-card ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => dispatch({ type: 'map/update', patch: { background: url, bgTile: t.tile } })}>
              <span className="me-thumb" style={{ backgroundImage: `url("${url}")` }} />
              <span>{t.name}</span>
            </button>
          );
        })}
      </div>
      <label className="me-upload btn small">
        Subir mi propio mapa de batalla
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      </label>
      {busy && <p className="muted small">Subiendo…</p>}
      {err && <p className="error-text small">{err}</p>}
    </>
  );
}

function ScenesTab({ state, dispatch }: { state: CampaignView; dispatch: Dispatch }) {
  const [q, setQ] = useState('');
  const hasProps = state.tokens.some((t) => t.prop);
  const list = SCENES.filter((s) => (s.name + s.description).toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <p className="muted small">Cambia el terreno y coloca el atrezo de la escena. Las criaturas y personajes se mantienen.</p>
      <input className="me-search" placeholder="Buscar escenas…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="me-grid scenes">
        {list.map((s) => (
          <button
            key={s.id}
            className="me-card scene"
            title={s.description}
            onClick={() => {
              if (!hasProps || confirm(`¿Cargar «${s.name}»? Se sustituirá el atrezo actual.`)) dispatch({ type: 'scene/apply', scene: s.id });
            }}
          >
            <span className="me-thumb" style={{ backgroundImage: `url("${terrainUrl(s.terrain)}")` }}>
              <span className="me-size">
                {s.cols}×{s.rows}
              </span>
              <span className="me-props">
                {[...new Set(s.props.map((p) => p[0]))].slice(0, 4).map((id) => (
                  <Icon key={id} name={`prop-${id}`} size={20} />
                ))}
              </span>
            </span>
            <span>{s.name}</span>
          </button>
        ))}
      </div>
    </>
  );
}

function PropsTab({ state, dispatch, onPlace }: { state: CampaignView; dispatch: Dispatch; onPlace: (id: string) => void }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<'Taberna' | 'Mazmorra' | 'Exterior' | 'Todo'>('Todo');
  const list = PROPS.filter((p) => (cat === 'Todo' || p.category === cat) && p.name.toLowerCase().includes(q.toLowerCase()));
  const count = state.tokens.filter((t) => t.prop).length;
  return (
    <>
      <input className="me-search" placeholder="Buscar objetos…" value={q} onChange={(e) => setQ(e.target.value)} />
      <Chips values={['Taberna', 'Mazmorra', 'Exterior'] as ('Taberna' | 'Mazmorra' | 'Exterior')[]} value={cat} onChange={setCat} />
      <div className="me-grid props">
        {list.map((p) => (
          <button key={p.id} className="me-card prop" onClick={() => onPlace(p.id)} title={`Colocar ${p.name.toLowerCase()} (${p.size}×${p.size})`}>
            <Icon name={`prop-${p.id}`} size={30} />
            <span>{p.name}</span>
          </button>
        ))}
      </div>
      <div className="row gap">
        <span className="muted small">
          {count} objetos en el mapa. Aparecen en el centro de la vista; después arrástralos y gíralos.
        </span>
        <span className="spacer" />
        {count > 0 && (
          <button className="btn tiny danger ghost" onClick={() => confirm('¿Quitar todo el atrezo del mapa?') && dispatch({ type: 'props/clear' })}>
            Quitar todo
          </button>
        )}
      </div>
    </>
  );
}

function SettingsTab({ state, dispatch }: { state: CampaignView; dispatch: Dispatch }) {
  const m = state.map;
  const set = (patch: Partial<Omit<MapState, 'revealed'>>) => dispatch({ type: 'map/update', patch });
  return (
    <div className="form-grid">
      <label>
        Columnas
        <NumberField value={m.cols} min={5} max={120} onChange={(n) => set({ cols: n })} />
      </label>
      <label>
        Filas
        <NumberField value={m.rows} min={5} max={120} onChange={(n) => set({ rows: n })} />
      </label>
      <label>
        Pies por casilla
        <NumberField value={m.feetPerCell} min={1} max={100} onChange={(n) => set({ feetPerCell: n })} />
      </label>
      {!!m.bgTile && (
        <label>
          Escala del terreno
          <NumberField value={m.bgTile} min={1} max={20} onChange={(n) => set({ bgTile: Math.max(1, n) })} />
        </label>
      )}
      <label className="check span2">
        <input type="checkbox" checked={m.showGrid} onChange={(e) => set({ showGrid: e.target.checked })} /> Mostrar grilla
      </label>
      <label className="check span2">
        <input type="checkbox" checked={m.fogEnabled} onChange={(e) => set({ fogEnabled: e.target.checked })} /> Niebla de guerra
      </label>
      {m.fogEnabled && (
        <div className="row gap span2">
          <button className="btn small" onClick={() => dispatch({ type: 'fog/all', reveal: true })}>
            Revelar todo
          </button>
          <button className="btn small" onClick={() => dispatch({ type: 'fog/all', reveal: false })}>
            Cubrir todo
          </button>
        </div>
      )}
    </div>
  );
}
