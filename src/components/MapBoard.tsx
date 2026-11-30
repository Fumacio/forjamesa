import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CampaignView, Ping, Token } from '../../shared/types.ts';
import { CONDITIONS } from '../../shared/rules.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { uploadImage } from '../lib/useCampaign.ts';
import { Icon, MAP_PRESETS, Modal, NumberField, tokenIcon } from './ui.tsx';
import TokenCard, { canControl } from './TokenCard.tsx';
import { PROPS } from '../../shared/props.ts';

// El motor 3D (three.js) solo se descarga si alguien activa el modo 3D
const Board3D = lazy(() => import('./Board3D.tsx'));

type Tool = 'select' | 'ruler' | 'reveal' | 'hide' | 'ping';

interface Props {
  state: CampaignView;
  dispatch: Dispatch;
  pings: (Ping & { id: number })[];
  sendPing: (p: Omit<Ping, 'by'>) => void;
  campaignId: string;
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** Petición de centrar la vista en una ficha (cambia `n` para repetirla). */
  focus: { id: string; n: number } | null;
}

const FOLLOW_KEY = 'forjamesa.seguirTurno';
const MODE3D_KEY = 'forjamesa.modo3d';
const readMode3d = () => {
  try {
    return localStorage.getItem(MODE3D_KEY) === '1';
  } catch {
    return false;
  }
};
const readFollow = () => {
  try {
    return localStorage.getItem(FOLLOW_KEY) !== '0';
  } catch {
    return true;
  }
};

interface View {
  x: number;
  y: number;
  scale: number;
}

type Drag =
  | { kind: 'pan'; startX: number; startY: number; view: View }
  | { kind: 'token'; id: string; cellX: number; cellY: number; offX: number; offY: number; moved: boolean }
  | { kind: 'ruler'; from: [number, number]; to: [number, number] }
  | { kind: 'fog'; cells: Set<string>; reveal: boolean };

export default function MapBoard({ state, dispatch, pings, sendPing, campaignId, selected, onSelect: setSelected, focus }: Props) {
  const { map } = state;
  const isGm = state.me.isGm;
  const cell = map.cellPx;
  const W = map.cols * cell;
  const H = map.rows * cell;

  const viewportRef = useRef<HTMLDivElement>(null);
  const fogRef = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 });
  const [tool, setTool] = useState<Tool>('select');
  const [brush, setBrush] = useState(1);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [ruler, setRuler] = useState<{ from: [number, number]; to: [number, number] } | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showProps, setShowProps] = useState(false);
  const [follow, setFollow] = useState(readFollow);
  const [panning, setPanning] = useState(false);
  const [mode3d, setMode3d] = useState(readMode3d);
  const [panReq, setPanReq] = useState<{ x: number; y: number; n: number } | null>(null);
  const [resetReq, setResetReq] = useState(0);
  const fitted = useRef(false);

  const toggle3d = () => {
    setMode3d((m) => {
      try {
        localStorage.setItem(MODE3D_KEY, m ? '0' : '1');
      } catch {
        /* sin almacenamiento */
      }
      return !m;
    });
    setDrag(null);
    setRuler(null);
  };

  /** Centra la vista en una ficha con una transición corta. */
  const panTo = useCallback(
    (t: Token) => {
      if (mode3d) {
        setPanReq({ x: t.x + t.size / 2, y: t.y + t.size / 2, n: Date.now() });
        return;
      }
      const el = viewportRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      setPanning(true);
      setView((v) => ({ ...v, x: r.width / 2 - (t.x + t.size / 2) * cell * v.scale, y: r.height / 2 - (t.y + t.size / 2) * cell * v.scale }));
      window.setTimeout(() => setPanning(false), 450);
    },
    [cell, mode3d],
  );

  // Seguir el turno: al cambiar el turno, la cámara va a la ficha activa
  const turnId = state.combat.active ? state.combat.turnTokenId : null;
  useEffect(() => {
    if (!follow || !turnId) return;
    const t = state.tokens.find((x) => x.id === turnId && x.onMap);
    if (t) panTo(t);
  }, [turnId, follow]); // eslint-disable-line react-hooks/exhaustive-deps

  // Centrar a petición (clic en la iniciativa)
  useEffect(() => {
    if (!focus) return;
    const t = state.tokens.find((x) => x.id === focus.id && x.onMap);
    if (t) panTo(t);
  }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleFollow = () => {
    setFollow((f) => {
      try {
        localStorage.setItem(FOLLOW_KEY, f ? '0' : '1');
      } catch {
        /* sin almacenamiento */
      }
      return !f;
    });
  };

  const fit = useCallback(() => {
    if (mode3d) {
      setResetReq((n) => n + 1);
      return;
    }
    const el = viewportRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const scale = Math.min(r.width / W, r.height / H, 1.5) * 0.95;
    setView({ scale, x: (r.width - W * scale) / 2, y: (r.height - H * scale) / 2 });
  }, [W, H, mode3d]);

  useLayoutEffect(() => {
    if (!fitted.current) {
      fit();
      fitted.current = true;
    }
  }, [fit]);

  const revealed = useMemo(() => new Set(map.revealed), [map.revealed]);
  const pendingFog = drag?.kind === 'fog' ? drag : null;

  // Niebla de guerra: un píxel por celda, escalado con CSS
  useEffect(() => {
    const cv = fogRef.current;
    if (!cv || !map.fogEnabled) return;
    cv.width = map.cols;
    cv.height = map.rows;
    const ctx = cv.getContext('2d')!;
    ctx.clearRect(0, 0, map.cols, map.rows);
    ctx.fillStyle = '#07060c';
    for (let y = 0; y < map.rows; y++)
      for (let x = 0; x < map.cols; x++) {
        const k = `${x},${y}`;
        let vis = revealed.has(k);
        if (pendingFog?.cells.has(k)) vis = pendingFog.reveal;
        if (!vis) ctx.fillRect(x, y, 1, 1);
      }
  }, [map.fogEnabled, map.cols, map.rows, revealed, pendingFog, mode3d]);

  const toWorld = (clientX: number, clientY: number) => {
    const r = viewportRef.current!.getBoundingClientRect();
    return { x: (clientX - r.left - view.x) / view.scale, y: (clientY - r.top - view.y) / view.scale };
  };
  const toCell = (clientX: number, clientY: number): [number, number] => {
    const w = toWorld(clientX, clientY);
    return [Math.max(0, Math.min(map.cols - 1, Math.floor(w.x / cell))), Math.max(0, Math.min(map.rows - 1, Math.floor(w.y / cell)))];
  };
  const brushCells = (cx: number, cy: number) => {
    const out: string[] = [];
    const r = Math.floor(brush / 2);
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x >= 0 && y >= 0 && x < map.cols && y < map.rows) out.push(`${x},${y}`);
      }
    return out;
  };

  // Zoom con la rueda. Se registra como listener nativo no pasivo para poder cancelar el
  // desplazamiento de la página (y el zoom del navegador con Ctrl/pinza en el panel táctil).
  const mode3dRef = useRef(mode3d);
  mode3dRef.current = mode3d;
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement).closest('.map-ui, .modal-backdrop')) return;
      e.preventDefault();
      if (mode3dRef.current) return; // en 3D el zoom lo gestiona la cámara orbital
      const r = el.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      const factor = Math.exp(-delta * (e.ctrlKey ? 0.01 : 0.0015));
      setView((v) => {
        const scale = Math.min(4, Math.max(0.15, v.scale * factor));
        const k = scale / v.scale;
        return { scale, x: mx - (mx - v.x) * k, y: my - (my - v.y) * k };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('.map-ui, .modal-backdrop')) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const [cx, cy] = toCell(e.clientX, e.clientY);

    if (e.button === 1 || e.button === 2 || (e.button === 0 && e.shiftKey)) {
      setDrag({ kind: 'pan', startX: e.clientX, startY: e.clientY, view });
      return;
    }
    if (tool === 'ping' || e.altKey) {
      const w = toWorld(e.clientX, e.clientY);
      sendPing({ x: w.x / cell, y: w.y / cell, color: isGm ? '#e0a84f' : '#5fa8ff' });
      return;
    }
    if (tool === 'ruler') {
      setRuler(null);
      setDrag({ kind: 'ruler', from: [cx, cy], to: [cx, cy] });
      return;
    }
    if ((tool === 'reveal' || tool === 'hide') && isGm) {
      setDrag({ kind: 'fog', cells: new Set(brushCells(cx, cy)), reveal: tool === 'reveal' });
      return;
    }
    // Selección / arrastre de fichas
    const tokenEl = (e.target as HTMLElement).closest<HTMLElement>('[data-token]');
    if (tokenEl) {
      const t = state.tokens.find((x) => x.id === tokenEl.dataset.token);
      if (t) {
        setSelected(t.id);
        if (canControl(state, t)) {
          setDrag({ kind: 'token', id: t.id, cellX: t.x, cellY: t.y, offX: cx - t.x, offY: cy - t.y, moved: false });
        }
        return;
      }
    }
    setSelected(null);
    setDrag({ kind: 'pan', startX: e.clientX, startY: e.clientY, view });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag) return;
    if (drag.kind === 'pan') {
      setView({ ...drag.view, x: drag.view.x + e.clientX - drag.startX, y: drag.view.y + e.clientY - drag.startY });
      return;
    }
    const [cx, cy] = toCell(e.clientX, e.clientY);
    if (drag.kind === 'token') {
      const t = state.tokens.find((x) => x.id === drag.id);
      const size = t?.size ?? 1;
      const nx = Math.max(0, Math.min(map.cols - size, cx - drag.offX));
      const ny = Math.max(0, Math.min(map.rows - size, cy - drag.offY));
      if (nx !== drag.cellX || ny !== drag.cellY) setDrag({ ...drag, cellX: nx, cellY: ny, moved: true });
    } else if (drag.kind === 'ruler') {
      if (cx !== drag.to[0] || cy !== drag.to[1]) setDrag({ ...drag, to: [cx, cy] });
    } else if (drag.kind === 'fog') {
      const cells = brushCells(cx, cy);
      if (cells.some((c) => !drag.cells.has(c))) setDrag({ ...drag, cells: new Set([...drag.cells, ...cells]) });
    }
  };

  const onPointerUp = () => {
    if (!drag) return;
    if (drag.kind === 'token' && drag.moved) dispatch({ type: 'token/move', id: drag.id, x: drag.cellX, y: drag.cellY });
    if (drag.kind === 'ruler') setRuler({ from: drag.from, to: drag.to });
    if (drag.kind === 'fog') dispatch({ type: 'fog/paint', cells: [...drag.cells], reveal: drag.reveal });
    setDrag(null);
  };

  // Teclas rápidas
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isGm && state.combat.active && (e.key === 'n' || e.key === 'N')) dispatch({ type: 'combat/next' });
      if (isGm && state.combat.active && (e.key === 'b' || e.key === 'B')) dispatch({ type: 'combat/prev' });
      if (e.key === 'c' || e.key === 'C') {
        const t = state.tokens.find((x) => x.id === (selected ?? state.combat.turnTokenId));
        if (t) panTo(t);
      }
      const keys: Record<string, Tool> = { v: 'select', r: 'ruler', p: 'ping' };
      if (isGm) Object.assign(keys, { f: 'reveal', h: 'hide' });
      const t = keys[e.key.toLowerCase()];
      if (t) setTool(t);
      if (e.key === 'Escape') {
        setSelected(null);
        setRuler(null);
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected && isGm) {
        const tok = state.tokens.find((x) => x.id === selected);
        if (tok && confirm(`¿Quitar ${tok.name} de la mesa?`)) dispatch({ type: 'token/remove', id: selected });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isGm, selected, state.tokens, state.combat, dispatch, panTo, setSelected]);

  const activeRuler = drag?.kind === 'ruler' ? drag : ruler;
  const visibleTokens = useMemo(
    () =>
      state.tokens.filter((t) => {
        if (!t.onMap) return false;
        if (isGm || !map.fogEnabled || canControl(state, t) || t.kind === 'pc') return true;
        return revealed.has(`${t.x},${t.y}`);
      }),
    [state, isGm, map.fogEnabled, revealed],
  );
  const icons = useMemo(
    () => Object.fromEntries(state.tokens.map((t) => [t.id, tokenIcon(t, state.characters)])),
    [state.tokens, state.characters],
  );
  const selectedToken = state.tokens.find((t) => t.id === selected);

  const tools: { id: Tool; icon: string; label: string; gm?: boolean }[] = [
    { id: 'select', icon: 'mover', label: 'Mover y seleccionar (V)' },
    { id: 'ruler', icon: 'regla', label: 'Medir distancia (R)' },
    { id: 'ping', icon: 'senal', label: 'Señalar un punto (P o Alt+clic)' },
    { id: 'reveal', icon: 'revelar', label: 'Revelar zona (F)', gm: true },
    { id: 'hide', icon: 'niebla', label: 'Cubrir con niebla (H)', gm: true },
  ];

  return (
    <div
      className={`map-viewport tool-${tool} ${mode3d ? 'is-3d' : ''}`}
      ref={viewportRef}
      onPointerDown={mode3d ? undefined : onPointerDown}
      onPointerMove={mode3d ? undefined : onPointerMove}
      onPointerUp={mode3d ? undefined : onPointerUp}
      onPointerCancel={mode3d ? undefined : onPointerUp}
      onContextMenu={(e) => e.preventDefault()}
    >
      {mode3d ? (
        <Suspense fallback={<div className="board3d-loading">Preparando la mesa en 3D…</div>}>
          <Board3D
            state={state}
            tokens={visibleTokens}
            icons={icons}
            tool={tool}
            brush={brush}
            selected={selected}
            pings={pings}
            panRequest={panReq}
            resetRequest={resetReq}
            canControl={(t) => canControl(state, t)}
            onSelect={setSelected}
            onMove={(id, x, y) => dispatch({ type: 'token/move', id, x, y })}
            onPing={(x, y) => sendPing({ x, y, color: isGm ? '#e0a84f' : '#5fa8ff' })}
            onFog={(cells, reveal) => dispatch({ type: 'fog/paint', cells, reveal })}
          />
        </Suspense>
      ) : (
      <div className={`map-world ${panning ? 'panning' : ''}`} style={{ width: W, height: H, transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}>
        {!map.background ? (
          <div className="map-bg default" />
        ) : map.bgTile ? (
          <div className="map-bg" style={{ backgroundImage: `url("${map.background}")`, backgroundSize: `${map.bgTile * cell}px` }} />
        ) : (
          <img className="map-bg" src={map.background} alt="" draggable={false} />
        )}
        <div className="map-vignette" />
        {map.showGrid && <div className="map-grid" style={{ backgroundSize: `${cell}px ${cell}px` }} />}

        {visibleTokens.map((t) => {
          const dragging = drag?.kind === 'token' && drag.id === t.id;
          const x = dragging ? drag.cellX : t.x;
          const y = dragging ? drag.cellY : t.y;
          return (
            <TokenView
              key={t.id}
              t={t}
              cell={cell}
              x={x}
              y={y}
              icon={tokenIcon(t, state.characters)}
              isTurn={state.combat.active && state.combat.turnTokenId === t.id}
              selected={selected === t.id}
              dragging={dragging}
              moved={dragging ? Math.max(Math.abs(x - t.x), Math.abs(y - t.y)) * map.feetPerCell : 0}
            />
          );
        })}

        {map.fogEnabled && <canvas ref={fogRef} className={`fog ${isGm ? 'gm' : ''}`} style={{ width: W, height: H }} />}

        {activeRuler && <RulerView r={activeRuler} cell={cell} feet={map.feetPerCell} />}

        {pings.map((p) => (
          <div key={p.id} className="ping" style={{ left: p.x * cell, top: p.y * cell, borderColor: p.color }}>
            <span style={{ background: p.color }}>{p.by}</span>
          </div>
        ))}
      </div>
      )}

      <div className="map-ui map-toolbar">
        <button
          className={`tool mode-toggle ${mode3d ? 'active' : ''}`}
          title={mode3d ? 'Volver a la vista 2D' : 'Ver la mesa en 3D (clic derecho y arrastrar para girar)'}
          aria-label="Vista 3D"
          aria-pressed={mode3d}
          onClick={toggle3d}
        >
          {mode3d ? '2D' : '3D'}
        </button>
        <span className="sep" />
        {tools
          .filter((t) => !t.gm || isGm)
          .map((t) => (
            <button key={t.id} className={`tool ${tool === t.id ? 'active' : ''}`} title={t.label} aria-label={t.label} onClick={() => setTool(t.id)}>
              <Icon name={t.icon} size={20} />
            </button>
          ))}
        {(tool === 'reveal' || tool === 'hide') && (
          <select value={brush} onChange={(e) => setBrush(Number(e.target.value))} title="Tamaño del pincel">
            <option value={1}>1×1</option>
            <option value={3}>3×3</option>
            <option value={5}>5×5</option>
            <option value={9}>9×9</option>
          </select>
        )}
        <span className="sep" />
        <button className="tool" title="Ver el mapa entero" aria-label="Ver el mapa entero" onClick={fit}>
          <Icon name="brujula" size={20} />
        </button>
        <button
          className={`tool ${follow ? 'active' : ''}`}
          title={follow ? 'La cámara sigue el turno (clic para desactivar)' : 'Seguir el turno con la cámara'}
          aria-label="Seguir el turno"
          aria-pressed={follow}
          onClick={toggleFollow}
        >
          <Icon name="espadas" size={20} />
        </button>
        {isGm && (
          <>
            <button
              className={`tool ${map.showGrid ? 'active' : ''}`}
              title={map.showGrid ? 'Ocultar grilla' : 'Mostrar grilla'}
              aria-label="Grilla"
              onClick={() => dispatch({ type: 'map/update', patch: { showGrid: !map.showGrid } })}
            >
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
                <path d="M6 1v16M12 1v16M1 6h16M1 12h16" stroke="currentColor" strokeWidth="1.6" fill="none" />
              </svg>
            </button>
            <button
              className={`tool ${map.fogEnabled ? 'active' : ''}`}
              title={map.fogEnabled ? 'Desactivar niebla de guerra' : 'Activar niebla de guerra'}
              aria-label="Niebla de guerra"
              onClick={() => dispatch({ type: 'map/update', patch: { fogEnabled: !map.fogEnabled } })}
            >
              <Icon name="oculto" size={20} />
            </button>
            <button className="tool" title="Elegir mapa y medidas" aria-label="Elegir mapa y medidas" onClick={() => setShowSettings(true)}>
              <Icon name="mapa" size={20} />
            </button>
            <button
              className={`tool ${showProps ? 'active' : ''}`}
              title="Atrezo: mesas, sillas, cofres, árboles…"
              aria-label="Atrezo"
              aria-pressed={showProps}
              onClick={() => setShowProps((v) => !v)}
            >
              <Icon name="atrezo" size={20} />
            </button>
          </>
        )}
      </div>

      {showProps && isGm && (
        <PropPalette
          onPick={(id) => {
            // En 2D se coloca en el centro de la vista; en 3D, en el centro del mapa
            const el = viewportRef.current;
            if (!mode3d && el) {
              const r = el.getBoundingClientRect();
              const cx = Math.floor((r.width / 2 - view.x) / view.scale / cell);
              const cy = Math.floor((r.height / 2 - view.y) / view.scale / cell);
              dispatch({ type: 'token/addProp', prop: id, x: cx, y: cy });
            } else dispatch({ type: 'token/addProp', prop: id });
          }}
          onClose={() => setShowProps(false)}
        />
      )}

            {selectedToken && (
        <div className="map-ui token-float">
          <div className="row">
            <strong>{selectedToken.name}</strong>
            <span className="spacer" />
            {selectedToken.ac >= 0 && !selectedToken.prop && <span className="pill">CA {selectedToken.ac}</span>}
            <button className="btn ghost tiny" onClick={() => setSelected(null)}>
              ✕
            </button>
          </div>
          <TokenCard state={state} token={selectedToken} dispatch={dispatch} />
        </div>
      )}

      {showSettings && <MapSettings state={state} dispatch={dispatch} campaignId={campaignId} onClose={() => setShowSettings(false)} />}
    </div>
  );
}

function TokenView({
  t,
  cell,
  x,
  y,
  icon,
  isTurn,
  selected,
  dragging,
  moved,
}: {
  t: Token;
  cell: number;
  x: number;
  y: number;
  icon: string;
  isTurn: boolean;
  selected: boolean;
  dragging: boolean;
  moved: number;
}) {
  const px = cell * t.size;
  const down = t.hp === 0;
  const number = /\s(\d+)$/.exec(t.name)?.[1];
  if (t.prop) {
    return (
      <div
        data-token={t.id}
        className={`token prop ${selected ? 'selected' : ''} ${dragging ? 'dragging' : ''} ${t.hidden ? 'hidden-token' : ''}`}
        style={{ left: x * cell, top: y * cell, width: px, height: px }}
        title={t.name}
      >
        <Icon name={icon} size={px * 0.86} style={{ transform: `rotate(${(t.rotation ?? 0) * 90}deg)` }} />
        <div className="token-name">{t.name}</div>
      </div>
    );
  }
  return (
    <div
      data-token={t.id}
      className={`token kind-${t.kind} ${isTurn ? 'turn' : ''} ${selected ? 'selected' : ''} ${dragging ? 'dragging' : ''} ${down ? 'down' : ''} ${t.hidden ? 'hidden-token' : ''}`}
      style={{ left: x * cell, top: y * cell, width: px, height: px, ['--c' as string]: t.color }}
      title={t.name}
    >
      <div className="token-face" style={t.imageUrl ? { backgroundImage: `url("${t.imageUrl}")` } : undefined}>
        {!t.imageUrl && <Icon name={icon} size={px * 0.58} />}
      </div>
      {number && <span className="token-num">{number}</span>}
      {dragging && moved > 0 && (
        <span className="token-moved">
          {moved} pies · {(moved * 0.3).toLocaleString('es', { maximumFractionDigits: 1 })} m
        </span>
      )}
      {t.conditions.length > 0 && (
        <div className="token-conds">
          {t.conditions.slice(0, 4).map((c) => (
            <span key={c}>{CONDITIONS.find((x) => x.name === c)?.icon ?? '•'}</span>
          ))}
        </div>
      )}
      {t.maxHp > 0 && (
        <div className="token-hp">
          <div style={{ width: `${Math.max(0, Math.min(1, t.hp / t.maxHp)) * 100}%` }} />
        </div>
      )}
      <div className="token-name">{t.name}</div>
    </div>
  );
}

function PropPalette({ onPick, onClose }: { onPick: (id: string) => void; onClose: () => void }) {
  const cats = ['Taberna', 'Mazmorra', 'Exterior'] as const;
  const [cat, setCat] = useState<(typeof cats)[number]>('Taberna');
  return (
    <div className="map-ui prop-palette sheet-paper" role="dialog" aria-label="Atrezo">
      <div className="row">
        <strong>Atrezo</strong>
        <span className="spacer" />
        <button className="btn ghost tiny" onClick={onClose} aria-label="Cerrar">
          ✕
        </button>
      </div>
      <div className="prop-cats" role="tablist">
        {cats.map((c) => (
          <button key={c} role="tab" aria-selected={cat === c} className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>
            {c}
          </button>
        ))}
      </div>
      <div className="prop-grid">
        {PROPS.filter((p) => p.category === cat).map((p) => (
          <button key={p.id} className="prop-item" onClick={() => onPick(p.id)} title={`Colocar ${p.name.toLowerCase()} (${p.size}×${p.size})`}>
            <Icon name={`prop-${p.id}`} size={30} />
            <span>{p.name}</span>
          </button>
        ))}
      </div>
      <p className="muted small">Aparece en el centro de la vista; luego arrástralo. Selecciónalo para girarlo o quitarlo.</p>
    </div>
  );
}

function RulerView({ r, cell, feet }: { r: { from: [number, number]; to: [number, number] }; cell: number; feet: number }) {
  const [x1, y1] = r.from.map((v) => (v + 0.5) * cell);
  const [x2, y2] = r.to.map((v) => (v + 0.5) * cell);
  const squares = Math.max(Math.abs(r.to[0] - r.from[0]), Math.abs(r.to[1] - r.from[1]));
  const ft = squares * feet;
  const m = (ft * 0.3).toLocaleString('es', { maximumFractionDigits: 1 });
  return (
    <svg className="ruler" width="100%" height="100%">
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      <circle cx={x1} cy={y1} r={6} />
      <circle cx={x2} cy={y2} r={6} />
      <g transform={`translate(${x2 + 12}, ${y2 - 12})`}>
        <rect x={0} y={-22} width={150} height={30} rx={6} />
        <text x={10} y={-2}>
          {ft} pies · {m} m · {squares} □
        </text>
      </g>
    </svg>
  );
}

function MapSettings({ state, dispatch, campaignId, onClose }: { state: CampaignView; dispatch: Dispatch; campaignId: string; onClose: () => void }) {
  const [m, setM] = useState({ ...state.map });
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setUploading(true);
    setErr(null);
    try {
      const url = await uploadImage(campaignId, f);
      // Ajusta columnas/filas a la proporción de la imagen
      const img = new Image();
      img.onload = () => {
        const cols = Math.min(120, Math.max(5, Math.round(img.width / 70)));
        const rows = Math.min(120, Math.max(5, Math.round((cols * img.height) / img.width)));
        setM((x) => ({ ...x, background: url, bgTile: 0, cols, rows }));
      };
      img.src = url;
      setM((x) => ({ ...x, background: url, bgTile: 0 }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    const ok = await dispatch({
      type: 'map/update',
      patch: { background: m.background, bgTile: m.bgTile ?? 0, cols: m.cols, rows: m.rows, cellPx: m.cellPx, feetPerCell: m.feetPerCell },
    });
    if (ok) onClose();
  };

  return (
    <Modal title="Elegir mapa" onClose={onClose} wide>
      <div className="preset-grid" role="group" aria-label="Terrenos">
        {MAP_PRESETS.map((p) => (
          <button
            key={p.id}
            aria-pressed={m.background === p.url}
            className={`preset ${m.background === p.url ? 'on' : ''}`}
            onClick={() => setM({ ...m, background: p.url, bgTile: p.tile })}
          >
            <span className="preset-img" style={{ backgroundImage: `url("${p.url}")` }} />
            <span>{p.name}</span>
          </button>
        ))}
      </div>
      <div className="form-grid">
        <label className="span2">
          O sube tu propio mapa de batalla (PNG, JPG o WEBP)
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
        {uploading && <p className="muted span2">Subiendo…</p>}
        {err && <p className="error-text span2">{err}</p>}
        {m.background && !m.bgTile && (
          <div className="span2 bg-preview">
            <img src={m.background} alt="Vista previa" />
            <button className="btn small ghost" onClick={() => setM({ ...m, background: '' })}>
              Quitar imagen
            </button>
          </div>
        )}
        <label>
          Columnas
          <NumberField value={m.cols} min={5} max={120} onChange={(n) => setM({ ...m, cols: n })} />
        </label>
        <label>
          Filas
          <NumberField value={m.rows} min={5} max={120} onChange={(n) => setM({ ...m, rows: n })} />
        </label>
        <label>
          Tamaño de casilla (px)
          <NumberField value={m.cellPx} min={24} max={200} onChange={(n) => setM({ ...m, cellPx: n })} />
        </label>
        <label>
          Pies por casilla
          <NumberField value={m.feetPerCell} min={1} max={100} onChange={(n) => setM({ ...m, feetPerCell: n })} />
        </label>
        {!!m.bgTile && (
          <label>
            Escala de la textura (casillas)
            <NumberField value={m.bgTile} min={1} max={20} onChange={(n) => setM({ ...m, bgTile: Math.max(1, n) })} />
          </label>
        )}
      </div>
      <div className="row gap wrap" style={{ marginTop: 12 }}>
        <button className="btn ghost small" onClick={() => dispatch({ type: 'fog/all', reveal: true })}>
          Revelar todo
        </button>
        <button className="btn ghost small" onClick={() => dispatch({ type: 'fog/all', reveal: false })}>
          Cubrir todo
        </button>
        <span className="spacer" />
        <button className="btn primary" onClick={save} disabled={uploading}>
          Guardar
        </button>
      </div>
    </Modal>
  );
}
