import { useState } from 'react';
import type { CampaignView, MapState } from '../../shared/types.ts';
import { PROPS } from '../../shared/props.ts';
import { SCENES, TERRAINS, terrainUrl, type TerrainCategory } from '../../shared/terrains.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { uploadImage } from '../lib/useCampaign.ts';
import { Icon, NumberField } from './ui.tsx';
import { detectGrid } from '../lib/gridDetect.ts';
import { ask } from '../lib/dialogs.tsx';

type Tab = 'terrenos' | 'escenas' | 'atrezo' | 'ajustes';

/** Panel lateral del DM para el mapa: terrenos, escenas preajustadas, atrezo y medidas. */
export default function MapEditor({
  state,
  dispatch,
  campaignId,
  onPlaceProp,
  onClose,
  paintTerrain,
  onPaintPick,
  onStopPaint,
}: {
  state: CampaignView;
  dispatch: Dispatch;
  campaignId: string;
  onPlaceProp: (id: string) => void;
  onClose: () => void;
  /** Suelo activo del pincel (null si no se está pintando). */
  paintTerrain: string | null;
  onPaintPick: (id: string) => void;
  onStopPaint: () => void;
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
        {tab === 'terrenos' && (
          <TerrainTab state={state} dispatch={dispatch} campaignId={campaignId} paintTerrain={paintTerrain} onPaintPick={onPaintPick} onStopPaint={onStopPaint} />
        )}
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

function TerrainTab({
  state,
  dispatch,
  campaignId,
  paintTerrain,
  onPaintPick,
  onStopPaint,
}: {
  state: CampaignView;
  dispatch: Dispatch;
  campaignId: string;
  paintTerrain: string | null;
  onPaintPick: (id: string) => void;
  onStopPaint: () => void;
}) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<TerrainCategory | 'Todo'>('Todo');
  const [mode, setMode] = useState<'fill' | 'paint'>(paintTerrain ? 'paint' : 'fill');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const cats: TerrainCategory[] = ['Interiores', 'Mazmorras', 'Naturaleza', 'Agua y frío'];
  const list = TERRAINS.filter((t) => (cat === 'Todo' || t.category === cat) && t.name.toLowerCase().includes(q.toLowerCase()));
  const painted = Object.keys(state.map.tiles ?? {}).length;

  const onFile = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    setErr(null);
    try {
      const url = await uploadImage(campaignId, f);
      const img = await loadImage(url);
      // La imagen cubre todo el tablero: columnas y filas siguen su proporción y su cuadrícula
      const g = detectGrid(img);
      dispatch({ type: 'map/update', patch: { background: url, bgTile: 0, cols: g.cols, rows: g.rows } });
      setInfo(
        g.cellPx
          ? `Cuadrícula detectada: ${g.cellPx} px por casilla → ${g.cols}×${g.rows} casillas.`
          : `No vi una cuadrícula clara en la imagen; la ajusté a ${g.cols}×${g.rows} casillas. Puedes corregirlo en Ajustes.`,
      );
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const pick = (id: string) => {
    if (mode === 'paint') onPaintPick(id);
    else {
      const t = TERRAINS.find((x) => x.id === id)!;
      dispatch({ type: 'map/update', patch: { background: terrainUrl(id), bgTile: t.tile } });
    }
  };

  return (
    <>
      <div className="me-mode" role="radiogroup" aria-label="Cómo aplicar el terreno">
        <button role="radio" aria-checked={mode === 'fill'} className={mode === 'fill' ? 'on' : ''} onClick={() => (setMode('fill'), onStopPaint())}>
          Todo el mapa
        </button>
        <button role="radio" aria-checked={mode === 'paint'} className={mode === 'paint' ? 'on' : ''} onClick={() => setMode('paint')}>
          <Icon name="pincel" size={15} /> Pintar zonas
        </button>
      </div>
      {mode === 'paint' && (
        <p className="me-help">
          {paintTerrain
            ? 'Arrastra sobre el tablero para pintar (caminos, suelos, charcas…). Cambia el tamaño del pincel en la barra superior; la goma borra lo pintado.'
            : 'Elige un suelo y arrastra sobre el tablero para pintarlo encima del terreno base.'}
        </p>
      )}
      <input className="me-search" placeholder="Buscar terrenos…" value={q} onChange={(e) => setQ(e.target.value)} />
      <Chips values={cats} value={cat} onChange={setCat} />
      <div className="me-grid">
        {list.map((t) => {
          const url = terrainUrl(t.id);
          const on = mode === 'paint' ? paintTerrain === t.id : state.map.background === url;
          return (
            <button key={t.id} className={`me-card ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => pick(t.id)}>
              <span className="me-thumb" style={{ backgroundImage: `url("${url}")` }}>
                {mode === 'paint' && <Icon name="pincel" size={16} className="me-brush" />}
              </span>
              <span>{t.name}</span>
            </button>
          );
        })}
      </div>
      {painted > 0 && (
        <div className="row gap">
          <span className="muted small">{painted} casillas pintadas.</span>
          <span className="spacer" />
          <button className="btn tiny danger ghost" onClick={async () => (await ask('¿Borrar todo el terreno pintado?', { confirm: 'Borrar', danger: true })) && dispatch({ type: 'terrain/clear' })}>
            Borrar lo pintado
          </button>
        </div>
      )}
      <label className="me-upload btn small">
        Subir mi propio mapa de batalla
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      </label>
      <p className="muted small">El mapa subido ocupa todo el tablero: se detecta su cuadrícula y se ajustan columnas y filas.</p>
      {busy && <p className="muted small">Subiendo…</p>}
      {info && <p className="me-help">{info}</p>}
      {err && <p className="error-text small">{err}</p>}
    </>
  );
}

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo leer la imagen'));
    img.src = url;
  });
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
            onClick={async () => {
              if (!hasProps || (await ask(`¿Cargar «${s.name}»? Se sustituirá el atrezo actual.`, { confirm: 'Cargar escena' })))
                dispatch({ type: 'scene/apply', scene: s.id });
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
          <button className="btn tiny danger ghost" onClick={async () => (await ask('¿Quitar todo el atrezo del mapa?', { confirm: 'Quitar todo', danger: true })) && dispatch({ type: 'props/clear' })}>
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
  const uploaded = !!m.background && !m.bgTile; // imagen propia estirada a todo el mapa
  // Agrandar o achicar manteniendo la proporción (útil con mapas subidos)
  const scaleBy = (k: number) => {
    const cols = Math.min(120, Math.max(5, Math.round(m.cols * k)));
    const rows = Math.min(120, Math.max(5, Math.round((cols * m.rows) / m.cols)));
    if (cols !== m.cols || rows !== m.rows) set({ cols, rows });
  };
  const fitToImage = () => {
    const img = new Image();
    img.onload = () => {
      const g = detectGrid(img);
      set({ cols: g.cols, rows: g.rows });
    };
    img.src = m.background;
  };
  return (
    <div className="form-grid">
      <div className="span2 me-size-row">
        <span>
          Tamaño del mapa: <b>{m.cols}×{m.rows}</b> casillas ({m.cols * m.feetPerCell}×{m.rows * m.feetPerCell} pies)
        </span>
        <div className="row gap">
          <button className="btn small" onClick={() => scaleBy(0.8)} title="Achicar manteniendo la proporción">
            − Achicar
          </button>
          <button className="btn small" onClick={() => scaleBy(1.25)} title="Agrandar manteniendo la proporción">
            ＋ Agrandar
          </button>
          {uploaded && (
            <button className="btn small" onClick={fitToImage} title="Volver a detectar la cuadrícula de la imagen">
              Ajustar a la imagen
            </button>
          )}
        </div>
        {uploaded && <span className="muted small">Tu imagen siempre ocupa todo el tablero; al cambiar el tamaño cambian las casillas que caben en ella.</span>}
      </div>
      <label>
        Columnas
        <div className="row gap">
          <button className="btn tiny" onClick={() => set({ cols: m.cols - 1 })} aria-label="Una columna menos">−</button>
          <NumberField value={m.cols} min={5} max={120} onChange={(n) => set({ cols: n })} />
          <button className="btn tiny" onClick={() => set({ cols: m.cols + 1 })} aria-label="Una columna más">＋</button>
        </div>
      </label>
      <label>
        Filas
        <div className="row gap">
          <button className="btn tiny" onClick={() => set({ rows: m.rows - 1 })} aria-label="Una fila menos">−</button>
          <NumberField value={m.rows} min={5} max={120} onChange={(n) => set({ rows: n })} />
          <button className="btn tiny" onClick={() => set({ rows: m.rows + 1 })} aria-label="Una fila más">＋</button>
        </div>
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
      <div className="span2 me-danger">
        <button
          className="btn small danger"
          onClick={async () => {
            if (await ask('¿Vaciar el mapa? Se quitan todas las fichas, el atrezo y el terreno pintado. Las hojas de personaje y el bestiario se conservan.', { confirm: 'Vaciar mapa', danger: true }))
              dispatch({ type: 'map/clear' });
          }}
        >
          Vaciar el mapa
        </button>
      </div>
    </div>
  );
}
