import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CampaignView, DiceEvent, SpellFx, Ping, Token } from '../../shared/types.ts';
import { CONDITIONS } from '../../shared/rules.ts';
import { dragLimit, moveCost } from '../../shared/turns.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { Icon, tokenIcon } from './ui.tsx';
import SpellEffects from './SpellEffects.tsx';
import TokenCard, { canControl } from './TokenCard.tsx';
import MapEditor from './MapEditor.tsx';
import { brushArea, lineCells, renderPaint } from '../lib/terrainPaint.ts';
import { TERRAINS } from '../../shared/terrains.ts';
import { ask } from '../lib/dialogs.tsx';
import { setDropTarget } from '../lib/tokenDrag.ts';
import type { DropApi } from './Board3D.tsx';
import { aimPick, aimPlace, useAim } from '../lib/aim.ts';
import { areaCells } from '../../shared/areas.ts';
import { darkness, hasFog } from '../lib/fogCells.ts';
import { CellsLayer, PopsLayer, WallsLayer } from './MapOverlays.tsx';
import { DoorMenu, GroupBar, TokenMenu } from './TokenMenu.tsx';
import MapsMenu from './MapsMenu.tsx';
import type { LivePop } from '../lib/useCampaign.ts';

// El motor 3D (three.js) solo se descarga si alguien activa el modo 3D
const Board3D = lazy(() => import('./Board3D.tsx'));
const DiceOverlay = lazy(() => import('./DiceOverlay.tsx'));

type Tool = 'select' | 'ruler' | 'reveal' | 'hide' | 'ping' | 'paint' | 'erase' | 'wall' | 'door';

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
  /** Tiradas que llegan del servidor (públicas y privadas). */
  dice: DiceEvent[];
  fx: (SpellFx & { id: string })[];
  pops: LivePop[];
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
  | { kind: 'token'; id: string; cellX: number; cellY: number; offX: number; offY: number; moved: boolean; group?: string[] }
  | { kind: 'wall'; from: [number, number]; to: [number, number]; door: boolean }
  | { kind: 'box'; from: [number, number]; to: [number, number] }
  | { kind: 'ruler'; from: [number, number]; to: [number, number] }
  | { kind: 'fog'; cells: Set<string>; reveal: boolean; last: [number, number] }
  | { kind: 'paint' };

export default function MapBoard({ state, dispatch, pings, sendPing, campaignId, selected, onSelect: setSelected, focus, dice, fx, pops }: Props) {
  const { map } = state;
  // Tiradas públicas recientes: se lanzan sobre la mesa (3D) o sobre el mapa (2D)
  const diceSeen = useRef<Set<string> | null>(null);
  const [throws, setThrows] = useState<DiceEvent[]>([]);
  const [banner, setBanner] = useState<DiceEvent | null>(null);
  useEffect(() => {
    // Lo que ya había al entrar no se vuelve a tirar
    if (!diceSeen.current) {
      diceSeen.current = new Set(dice.map((d) => d.id));
      return;
    }
    const fresh = dice.filter((d) => !diceSeen.current!.has(d.id));
    fresh.forEach((d) => diceSeen.current!.add(d.id));
    const shown = fresh.filter((d) => d.public && d.dice.length);
    if (shown.length) setThrows((cur) => [...cur, ...shown].slice(-6));
  }, [dice]);
  useEffect(() => {
    if (!banner) return;
    const t = window.setTimeout(() => setBanner(null), 2800);
    return () => window.clearTimeout(t);
  }, [banner]);
  const onDiceSettled = useCallback((ev: DiceEvent) => setBanner(ev), []);
  const isGm = state.me.isGm;
  const cell = map.cellPx;
  const W = map.cols * cell;
  const H = map.rows * cell;

  const viewportRef = useRef<HTMLDivElement>(null);
  const fogRef = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 });
  const viewRef = useRef(view);
  viewRef.current = view;
  // Mientras se pellizca con dos dedos, el arrastre normal queda en pausa
  const pinchingRef = useRef(false);
  const [tool, setTool] = useState<Tool>('select');
  const [brush, setBrush] = useState(1);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [ruler, setRuler] = useState<{ from: [number, number]; to: [number, number] } | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [mapsOpen, setMapsOpen] = useState(false);
  const aim = useAim();
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  // Varias fichas a la vez (Ctrl + clic o Ctrl + arrastrar un recuadro)
  const [multi, setMulti] = useState<string[]>([]);
  // En combate la ficha no abre sus controles sola (tapan el mapa): se piden con clic derecho
  const [card, setCard] = useState<string | null>(null);
  useEffect(() => setCard(state.combat.active ? null : selected), [selected]); // eslint-disable-line react-hooks/exhaustive-deps
  const [menu, setMenu] = useState<{ kind: 'token' | 'wall'; id: string; x: number; y: number } | null>(null);
  const [mode3d, setMode3d] = useState(readMode3d);
  const [paintTerrain, setPaintTerrain] = useState('mazmorra');
  // Cambios de pintura aún no confirmados por el servidor (se ven al instante)
  const [optimistic, setOptimistic] = useState<Record<string, string | null>>({});
  const stroke = useRef<{ last: [number, number]; pending: Set<string>; erase: boolean; timer: number } | null>(null);

  const flushStroke = () => {
    const st = stroke.current;
    if (!st || !st.pending.size) return;
    dispatch({ type: 'terrain/paint', cells: [...st.pending], terrain: st.erase ? null : paintTerrain });
    st.pending.clear();
  };
  const strokeTo = (cx: number, cy: number) => {
    const st = stroke.current;
    if (!st) return;
    const cells = new Set<string>();
    for (const [x, y] of lineCells(st.last[0], st.last[1], cx, cy)) for (const k of brushArea(x, y, brush, map.cols, map.rows)) cells.add(k);
    st.last = [cx, cy];
    for (const k of cells) st.pending.add(k);
    setOptimistic((o) => {
      const n = { ...o };
      for (const k of cells) n[k] = st.erase ? null : paintTerrain;
      return n;
    });
  };
  const startStroke = (cx: number, cy: number, erase: boolean) => {
    stroke.current = { last: [cx, cy], pending: new Set(), erase, timer: window.setInterval(flushStroke, 150) };
    strokeTo(cx, cy);
  };
  const endStroke = () => {
    if (!stroke.current) return;
    window.clearInterval(stroke.current.timer);
    flushStroke();
    stroke.current = null;
  };

  // Quita de lo optimista lo que el servidor ya confirmó
  useEffect(() => {
    setOptimistic((o) => {
      const t = map.tiles ?? {};
      let changed = false;
      const n: Record<string, string | null> = {};
      for (const [k, v] of Object.entries(o)) {
        if ((v === null && !(k in t)) || t[k] === v) {
          changed = true;
          continue;
        }
        n[k] = v;
      }
      return changed ? n : o;
    });
  }, [map.tiles]);

  const tilesView = useMemo(() => {
    const t = { ...(map.tiles ?? {}) };
    for (const [k, v] of Object.entries(optimistic)) {
      if (v === null) delete t[k];
      else t[k] = v;
    }
    return t;
  }, [map.tiles, optimistic]);

  // Canvas del terreno pintado (compartido por 2D y 3D)
  const [paint, setPaint] = useState<{ canvas: HTMLCanvasElement | null; v: number }>({ canvas: null, v: 0 });
  useEffect(() => {
    let cancelled = false;
    const raf = requestAnimationFrame(() => {
      renderPaint({ cols: map.cols, rows: map.rows, tiles: tilesView }).then((canvas) => {
        if (!cancelled) setPaint((pt) => ({ canvas, v: pt.v + 1 }));
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [tilesView, map.cols, map.rows]);

  const paintRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = paintRef.current;
    if (!el) return;
    if (!paint.canvas) {
      el.width = el.height = 1;
      return;
    }
    el.width = paint.canvas.width;
    el.height = paint.canvas.height;
    el.getContext('2d')!.drawImage(paint.canvas, 0, 0);
  }, [paint, mode3d]);
  const [camCmd, setCamCmd] = useState<{ op: 'orbit' | 'tilt' | 'zoom'; v: number; n: number } | null>(null);
  /** Órdenes de cámara del dial: en 3D las ejecuta Board3D; en 2D solo hay zoom. */
  const cam = (op: 'orbit' | 'tilt' | 'zoom', v: number) => {
    if (mode3d) return setCamCmd({ op, v, n: Date.now() });
    if (op !== 'zoom') return;
    const el = viewportRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const mx = r.width / 2;
    const my = r.height / 2;
    setPanning(true);
    setView((vw) => {
      const scale = Math.min(4, Math.max(0.15, vw.scale * v));
      const k = scale / vw.scale;
      return { scale, x: mx - (mx - vw.x) * k, y: my - (my - vw.y) * k };
    });
    window.setTimeout(() => setPanning(false), 450);
  };
  const [follow, setFollow] = useState(readFollow);
  const [panning, setPanning] = useState(false);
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
  // Al volver de 3D a 2D, el mapa se encuadra entero
  const was3d = useRef(mode3d);
  useLayoutEffect(() => {
    if (was3d.current && !mode3d) fit();
    was3d.current = mode3d;
  }, [mode3d, fit]);

  const dark = useMemo(() => darkness(map, state.seen, isGm), [map.fogEnabled, map.revealed, map.vision, map.explored, state.seen, isGm]); // eslint-disable-line react-hooks/exhaustive-deps
  const fogOn = hasFog(map);
  const pendingFog = drag?.kind === 'fog' ? drag : null;

  // Niebla de guerra: un píxel por celda, escalado con CSS
  useEffect(() => {
    const cv = fogRef.current;
    if (!cv || !fogOn) return;
    cv.width = map.cols;
    cv.height = map.rows;
    const ctx = cv.getContext('2d')!;
    ctx.clearRect(0, 0, map.cols, map.rows);
    // Negro: nunca visto. Penumbra: ya explorado pero fuera de la vista ahora
    for (let y = 0; y < map.rows; y++)
      for (let x = 0; x < map.cols; x++) {
        const d = dark(`${x},${y}`, pendingFog);
        if (!d) continue;
        ctx.fillStyle = d === 2 ? '#07060c' : isGm ? 'rgba(7,6,12,0.45)' : 'rgba(7,6,12,0.62)';
        ctx.fillRect(x, y, 1, 1);
      }
  }, [fogOn, map.cols, map.rows, dark, pendingFog, mode3d, isGm]);

  const toWorld = (clientX: number, clientY: number) => {
    const r = viewportRef.current!.getBoundingClientRect();
    return { x: (clientX - r.left - view.x) / view.scale, y: (clientY - r.top - view.y) / view.scale };
  };
  const toCell = (clientX: number, clientY: number): [number, number] => {
    const w = toWorld(clientX, clientY);
    return [Math.max(0, Math.min(map.cols - 1, Math.floor(w.x / cell))), Math.max(0, Math.min(map.rows - 1, Math.floor(w.y / cell)))];
  };
  const brushCells = (cx: number, cy: number) => brushArea(cx, cy, brush, map.cols, map.rows);

  // Personajes y criaturas que se sueltan desde las listas
  const drop3d = useRef<DropApi | null>(null);
  const [dropHint, setDropHint] = useState<{ x: number; y: number; size: number } | null>(null);
  useEffect(() => {
    setDropTarget((phase, item, clientX, clientY) => {
      const over = phase !== 'end' && !!viewportRef.current?.contains(document.elementFromPoint(clientX, clientY));
      const c = over ? (mode3d ? drop3d.current?.cellAt(clientX, clientY) : toCell(clientX, clientY)) : null;
      const mid = Math.floor((item.size - 1) / 2);
      const at = c
        ? { x: Math.max(0, Math.min(map.cols - item.size, c[0] - mid)), y: Math.max(0, Math.min(map.rows - item.size, c[1] - mid)), size: item.size }
        : null;
      if (phase === 'drop' && at)
        dispatch(
          item.kind === 'character'
            ? { type: 'token/addCharacter', characterId: item.id, x: at.x, y: at.y }
            : { type: 'token/addMonster', monsterId: item.id, hidden: item.hidden, x: at.x, y: at.y },
        );
      if (mode3d) drop3d.current?.hint(phase === 'move' ? at : null);
      else setDropHint((old) => (phase !== 'move' ? null : old && at && old.x === at.x && old.y === at.y ? old : at));
      return !!at;
    });
    return () => setDropTarget(null);
  });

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
    // Pellizcar con dos dedos acerca y aleja (celulares y tabletas)
    let pinch: { d: number; mx: number; my: number; v: View } | null = null;
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const mid = (t: TouchList) => {
      const r = el.getBoundingClientRect();
      return { mx: (t[0].clientX + t[1].clientX) / 2 - r.left, my: (t[0].clientY + t[1].clientY) / 2 - r.top };
    };
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 2 || mode3dRef.current) return;
      pinch = { d: dist(e.touches) || 1, ...mid(e.touches), v: viewRef.current };
      pinchingRef.current = true;
    };
    const onTouchMove = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const { mx, my } = mid(e.touches);
      const { v } = pinch;
      const scale = Math.min(4, Math.max(0.15, (v.scale * dist(e.touches)) / pinch.d));
      const k = scale / v.scale;
      setView({ scale, x: mx - (pinch.mx - v.x) * k, y: my - (pinch.my - v.y) * k });
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length >= 2) return;
      pinch = null;
      pinchingRef.current = false;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd);
    el.addEventListener('touchcancel', onTouchEnd);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('.map-ui, .modal-backdrop')) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const [cx, cy] = toCell(e.clientX, e.clientY);
    const target = e.target as HTMLElement;
    const tokenHit = target.closest<HTMLElement>('[data-token]');
    const hitToken = tokenHit ? state.tokens.find((x) => x.id === tokenHit.dataset.token) : undefined;
    // Clic derecho sobre una ficha o una pared: su menú
    if (e.button === 2) {
      if (hitToken && canControl(state, hitToken)) {
        setSelected(hitToken.id);
        setMenu({ kind: 'token', id: hitToken.id, x: e.clientX, y: e.clientY });
        return;
      }
      const wallId = (target.closest('[data-wall]') as HTMLElement | null)?.dataset.wall;
      if (wallId && isGm) {
        setMenu({ kind: 'wall', id: wallId, x: e.clientX, y: e.clientY });
        return;
      }
    }
    // Apuntando un ataque o conjuro: el clic elige a quién o dónde
    if (aim && e.button === 0 && tool === 'select' && !e.altKey) {
      if (hitToken && aim.ok.has(hitToken.id) && !aim.area) return aimPick(hitToken.id);
      if (aim.area) {
        const w = toWorld(e.clientX, e.clientY);
        return aimPlace({ x: w.x / cell, y: w.y / cell });
      }
      if (!hitToken) return setDrag({ kind: 'pan', startX: e.clientX, startY: e.clientY, view });
    }
    // Puertas: un clic las abre o cierra
    const doorId = (target.closest('[data-door]') as HTMLElement | null)?.dataset.door;
    if (doorId && e.button === 0 && tool === 'select') {
      dispatch({ type: 'door/toggle', id: doorId });
      return;
    }
    if ((tool === 'wall' || tool === 'door') && isGm && e.button === 0) {
      const w = toWorld(e.clientX, e.clientY);
      const p: [number, number] = [Math.max(0, Math.min(map.cols, Math.round(w.x / cell))), Math.max(0, Math.min(map.rows, Math.round(w.y / cell)))];
      setDrag({ kind: 'wall', from: p, to: p, door: tool === 'door' });
      return;
    }
    if (tool === 'select' && e.button === 0 && (e.ctrlKey || e.metaKey)) {
      if (hitToken) {
        if (!canControl(state, hitToken)) return;
        const base = multi.length ? multi : selected ? [selected] : [];
        setMulti(base.includes(hitToken.id) ? base.filter((x) => x !== hitToken.id) : [...base, hitToken.id]);
        setSelected(hitToken.id);
        return;
      }
      const w = toWorld(e.clientX, e.clientY);
      setDrag({ kind: 'box', from: [w.x, w.y], to: [w.x, w.y] });
      return;
    }

    const onToken = isGm && tool === 'select' && !!(e.target as HTMLElement).closest('[data-token]');
    if (e.button === 1 || e.button === 2 || (e.button === 0 && e.shiftKey && !onToken)) {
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
      setDrag({ kind: 'fog', cells: new Set(brushCells(cx, cy)), reveal: tool === 'reveal', last: [cx, cy] });
      return;
    }
    if ((tool === 'paint' || tool === 'erase') && isGm) {
      startStroke(cx, cy, tool === 'erase');
      setDrag({ kind: 'paint' });
      return;
    }
    // Selección / arrastre de fichas
    const tokenEl = (e.target as HTMLElement).closest<HTMLElement>('[data-token]');
    if (tokenEl) {
      const t = state.tokens.find((x) => x.id === tokenEl.dataset.token);
      if (t) {
        setSelected(t.id);
        const group = multi.includes(t.id) && multi.length > 1 ? multi : undefined;
        if (!group) setMulti([]);
        if (canControl(state, t)) {
          setDrag({ kind: 'token', id: t.id, cellX: t.x, cellY: t.y, offX: cx - t.x, offY: cy - t.y, moved: false, group });
        }
        return;
      }
    }
    setSelected(null);
    setMulti([]);
    setDrag({ kind: 'pan', startX: e.clientX, startY: e.clientY, view });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (pinchingRef.current) return;
    if (aim?.area && !mode3d) {
      const w = toWorld(e.clientX, e.clientY);
      const h = { x: Math.round((w.x / cell) * 2) / 2, y: Math.round((w.y / cell) * 2) / 2 };
      if (!hover || hover.x !== h.x || hover.y !== h.y) setHover(h);
    }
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
    } else if (drag.kind === 'wall') {
      const w = toWorld(e.clientX, e.clientY);
      const p: [number, number] = [Math.max(0, Math.min(map.cols, Math.round(w.x / cell))), Math.max(0, Math.min(map.rows, Math.round(w.y / cell)))];
      if (p[0] !== drag.to[0] || p[1] !== drag.to[1]) setDrag({ ...drag, to: p });
    } else if (drag.kind === 'box') {
      const w = toWorld(e.clientX, e.clientY);
      setDrag({ ...drag, to: [w.x, w.y] });
    } else if (drag.kind === 'ruler') {
      if (cx !== drag.to[0] || cy !== drag.to[1]) setDrag({ ...drag, to: [cx, cy] });
    } else if (drag.kind === 'paint') {
      strokeTo(cx, cy);
    } else if (drag.kind === 'fog') {
      // Se recorren las casillas intermedias para no dejar huecos al mover rápido el ratón
      if (cx === drag.last[0] && cy === drag.last[1]) return;
      const cells = new Set(drag.cells);
      for (const [x, y] of lineCells(drag.last[0], drag.last[1], cx, cy)) for (const k of brushCells(x, y)) cells.add(k);
      setDrag({ ...drag, cells, last: [cx, cy] });
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!drag) return;
    // Mayús + arrastrar: el DM recoloca la ficha sin gastar movimiento
    if (drag.kind === 'token' && drag.moved) {
      const t = state.tokens.find((x) => x.id === drag.id);
      if (drag.group && t) dispatch({ type: 'tokens/move', ids: drag.group, dx: drag.cellX - t.x, dy: drag.cellY - t.y });
      else dispatch({ type: 'token/move', id: drag.id, x: drag.cellX, y: drag.cellY, force: (isGm && e.shiftKey) || undefined });
    }
    if (drag.kind === 'wall' && (drag.from[0] !== drag.to[0] || drag.from[1] !== drag.to[1]))
      dispatch({ type: 'walls/add', walls: [{ x1: drag.from[0], y1: drag.from[1], x2: drag.to[0], y2: drag.to[1], door: drag.door || undefined }] });
    if (drag.kind === 'box') {
      const [x0, x1] = [Math.min(drag.from[0], drag.to[0]) / cell, Math.max(drag.from[0], drag.to[0]) / cell];
      const [y0, y1] = [Math.min(drag.from[1], drag.to[1]) / cell, Math.max(drag.from[1], drag.to[1]) / cell];
      const ids = visibleTokens.filter((t) => canControl(state, t) && t.x + t.size > x0 && t.x < x1 && t.y + t.size > y0 && t.y < y1).map((t) => t.id);
      setMulti(ids);
      setSelected(ids[0] ?? null);
    }
    if (drag.kind === 'ruler') setRuler({ from: drag.from, to: drag.to });
    if (drag.kind === 'fog') dispatch({ type: 'fog/paint', cells: [...drag.cells], reveal: drag.reveal });
    if (drag.kind === 'paint') endStroke();
    setDrag(null);
  };

  // Teclas rápidas
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches('input, textarea, select')) return;
      // Deshacer y rehacer (DM)
      if (isGm && (e.ctrlKey || e.metaKey) && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 'z' && !e.shiftKey) {
          e.preventDefault();
          dispatch({ type: 'history/undo' });
        } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
          e.preventDefault();
          dispatch({ type: 'history/redo' });
        }
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isGm && state.combat.active && (e.key === 'n' || e.key === 'N')) dispatch({ type: 'combat/next' });
      if (isGm && state.combat.active && (e.key === 'b' || e.key === 'B')) dispatch({ type: 'combat/prev' });
      if (e.key === 'c' || e.key === 'C') {
        const t = state.tokens.find((x) => x.id === (selected ?? state.combat.turnTokenId));
        if (t) panTo(t);
      }
      const keys: Record<string, Tool> = { v: 'select', r: 'ruler', p: 'ping' };
      if (isGm) Object.assign(keys, { f: 'reveal', h: 'hide', t: 'paint', w: 'wall', d: 'door' });
      const t = keys[e.key.toLowerCase()];
      if (t) setTool(t);
      if (e.key === 'Escape') {
        setSelected(null);
        setMulti([]);
        setRuler(null);
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && multi.length > 1 && isGm) {
        const n = multi.length;
        ask(`¿Quitar ${n} fichas de la mesa?`, { confirm: 'Quitar', danger: true }).then((ok) => {
          if (ok) dispatch({ type: 'tokens/bulk', ids: multi, op: 'remove' }).then(() => setMulti([]));
        });
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected && isGm) {
        const tok = state.tokens.find((x) => x.id === selected);
        if (tok) ask(`¿Quitar ${tok.name} de la mesa?`, { confirm: 'Quitar', danger: true }).then((ok) => ok && dispatch({ type: 'token/remove', id: tok.id }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isGm, selected, multi, state.tokens, state.combat, dispatch, panTo, setSelected]);

  // Zona a la que llega la ficha que se arrastra con el movimiento que le queda
  const dragged = drag?.kind === 'token' ? state.tokens.find((t) => t.id === drag.id) : undefined;
  const limit = dragged && dragLimit(state, dragged);
  const reach = dragged && limit && {
    x: Math.max(0, dragged.x - limit.cells),
    y: Math.max(0, dragged.y - limit.cells),
    w: Math.min(map.cols, dragged.x + dragged.size + limit.cells) - Math.max(0, dragged.x - limit.cells),
    h: Math.min(map.rows, dragged.y + dragged.size + limit.cells) - Math.max(0, dragged.y - limit.cells),
  };

  const activeRuler = drag?.kind === 'ruler' ? drag : ruler;
  const visibleTokens = useMemo(
    () =>
      state.tokens.filter((t) => {
        if (!t.onMap) return false;
        if (isGm || !map.fogEnabled || canControl(state, t) || t.kind === 'pc') return true;
        return dark(`${t.x},${t.y}`) === 0;
      }),
    [state, isGm, map.fogEnabled, dark],
  );
  const icons = useMemo(
    () => Object.fromEntries(state.tokens.map((t) => [t.id, tokenIcon(t, state.characters)])),
    [state.tokens, state.characters],
  );
  const selectedToken = state.tokens.find((t) => t.id === selected);
  const aimFrom = aim?.from ? state.tokens.find((t) => t.id === aim.from && t.onMap) : undefined;
  const aimCells = aim ? Math.round(aim.max / map.feetPerCell) : 0;
  const aimArea = useMemo(() => {
    if (!aim?.area) return null;
    const at = aim.at ?? hover;
    if (!at) return null;
    return { cells: areaCells(aim.area, aim.area.from === 'yo' && aimFrom ? aimFrom : null, at, map), placed: !!aim.at };
  }, [aim, hover, aimFrom, map]);

  const tools: { id: Tool; icon: string; label: string; gm?: boolean }[] = [
    { id: 'select', icon: 'mover', label: 'Mover y seleccionar (V)' },
    { id: 'ruler', icon: 'regla', label: 'Medir distancia (R)' },
    { id: 'ping', icon: 'senal', label: 'Señalar un punto (P o Alt+clic)' },
    { id: 'reveal', icon: 'revelar', label: 'Revelar zona (F)', gm: true },
    { id: 'hide', icon: 'niebla', label: 'Cubrir con niebla (H)', gm: true },
    { id: 'paint', icon: 'pincel', label: 'Pintar terreno (T)', gm: true },
    { id: 'erase', icon: 'goma', label: 'Borrar terreno pintado', gm: true },
    { id: 'wall', icon: 'prop-muro', label: 'Dibujar paredes (W): arrastra de esquina a esquina. Clic derecho en una para borrarla', gm: true },
    { id: 'door', icon: 'prop-puerta', label: 'Poner puertas (D): arrastra de esquina a esquina. Clic en una puerta la abre o cierra', gm: true },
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
      // El navegador puede desplazar este contenedor (sin barras) al enfocar un control: se anula
      onScroll={(e) => {
        e.currentTarget.scrollLeft = 0;
        e.currentTarget.scrollTop = 0;
      }}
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
            camCommand={camCmd}
            paint={paint}
            onPaintStart={(x, y, erase) => startStroke(x, y, erase)}
            onPaintMove={(x, y) => strokeTo(x, y)}
            onPaintEnd={endStroke}
            canControl={(t) => canControl(state, t)}
            onSelect={setSelected}
            onMove={(id, x, y, force) => dispatch({ type: 'token/move', id, x, y, force: (isGm && force) || undefined })}
            onPing={(x, y) => sendPing({ x, y, color: isGm ? '#e0a84f' : '#5fa8ff' })}
            onFog={(cells, reveal) => dispatch({ type: 'fog/paint', cells, reveal })}
            dice={throws}
            onDiceSettled={onDiceSettled}
            fx={fx}
            dropRef={drop3d}
            dark={dark}
            pops={pops}
            onDoor={(id) => dispatch({ type: 'door/toggle', id })}
            onWall={(a, b, door) => dispatch({ type: 'walls/add', walls: [{ x1: a[0], y1: a[1], x2: b[0], y2: b[1], door: door || undefined }] })}
            onMenu={(kind, id, x, y) => {
              const t = kind === 'token' ? state.tokens.find((k) => k.id === id) : undefined;
              if (kind === 'token' && (!t || !canControl(state, t))) return;
              if (kind === 'wall' && !isGm) return;
              if (t) setSelected(t.id);
              setMenu({ kind, id, x, y });
            }}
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
        <canvas ref={paintRef} className="map-paint" style={{ width: W, height: H, display: paint.canvas ? undefined : 'none' }} />
        <div className="map-vignette" />
        {map.showGrid && <div className="map-grid" style={{ backgroundSize: `${cell}px ${cell}px`, ['--w' as string]: `${Math.max(1.4, 1.1 / view.scale)}px` }} />}
        {reach && <div className="map-reach" style={{ left: reach.x * cell, top: reach.y * cell, width: reach.w * cell, height: reach.h * cell }} />}

        {aimFrom && aim && aim.max > 0 && !aim.area && (
          <div className="map-reach aim-range" style={{ left: (aimFrom.x - aimCells) * cell, top: (aimFrom.y - aimCells) * cell, width: (aimFrom.size + 2 * aimCells) * cell, height: (aimFrom.size + 2 * aimCells) * cell }} />
        )}
        {aimArea && <CellsLayer cells={aimArea.cells} cell={cell} className={`area-cells ${aimArea.placed ? 'placed' : ''}`} />}
        {dropHint && <div className="map-drop" style={{ left: dropHint.x * cell, top: dropHint.y * cell, width: dropHint.size * cell, height: dropHint.size * cell }} />}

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
              moved={dragging ? moveCost(state, t, x - t.x, y - t.y) : 0}
              left={dragging ? (dragLimit(state, t)?.feet ?? null) : null}
              aim={!aim || aim.area ? null : aim.picked.includes(t.id) ? 'picked' : aim.ok.has(t.id) ? 'ok' : t.id === aim.from ? null : 'no'}
              multi={multi.length > 1 && multi.includes(t.id)}
            />
          );
        })}

        {(map.walls?.length || drag?.kind === 'wall') && (
          <WallsLayer walls={map.walls ?? []} cell={cell} isGm={isGm} erasing={tool === 'wall' || tool === 'door'} draft={drag?.kind === 'wall' ? { x1: drag.from[0], y1: drag.from[1], x2: drag.to[0], y2: drag.to[1], door: drag.door } : null} />
        )}
        {fogOn && <canvas ref={fogRef} className={`fog ${isGm ? 'gm' : ''}`} style={{ width: W, height: H }} />}

        {activeRuler && <RulerView r={activeRuler} cell={cell} feet={map.feetPerCell} />}

        <SpellEffects fx={fx} cell={cell} />
        <PopsLayer pops={pops} tokens={state.tokens} cell={cell} scale={view.scale} />
        {drag?.kind === 'box' && (
          <div className="select-box" style={{ left: Math.min(drag.from[0], drag.to[0]), top: Math.min(drag.from[1], drag.to[1]), width: Math.abs(drag.to[0] - drag.from[0]), height: Math.abs(drag.to[1] - drag.from[1]) }} />
        )}

        {pings.map((p) => (
          <div key={p.id} className="ping" style={{ left: p.x * cell, top: p.y * cell, borderColor: p.color }}>
            <span style={{ background: p.color }}>{p.by}</span>
          </div>
        ))}
      </div>
      )}

      <div className="map-ui map-topbar" role="toolbar" aria-label="Herramientas del tablero">
        <div className="tb-group seg" role="group" aria-label="Vista">
          <button className={!mode3d ? 'on' : ''} aria-pressed={!mode3d} onClick={() => mode3d && toggle3d()} title="Vista 2D">
            2D
          </button>
          <button className={mode3d ? 'on' : ''} aria-pressed={mode3d} onClick={() => !mode3d && toggle3d()} title="Vista 3D">
            3D
          </button>
        </div>
        <div className="tb-group" role="group" aria-label="Herramientas">
          {tools
            .filter((t) => !t.gm || isGm)
            .map((t) => (
              <button key={t.id} className={`tool ${tool === t.id ? 'active' : ''}`} title={t.label} aria-label={t.label} aria-pressed={tool === t.id} onClick={() => setTool(t.id)}>
                <Icon name={t.icon} size={19} />
              </button>
            ))}
          {tool === 'paint' && (
            <select value={paintTerrain} onChange={(e) => setPaintTerrain(e.target.value)} title="Suelo que pinta el pincel" aria-label="Suelo del pincel">
              {TERRAINS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
          {(tool === 'reveal' || tool === 'hide' || tool === 'paint' || tool === 'erase') && (
            <select value={brush} onChange={(e) => setBrush(Number(e.target.value))} title="Tamaño del pincel" aria-label="Tamaño del pincel">
              <option value={1}>1×1</option>
              <option value={2}>2×2</option>
              <option value={3}>3×3</option>
              <option value={5}>5×5</option>
              <option value={9}>9×9</option>
            </select>
          )}
        </div>
        <div className="tb-group" role="group" aria-label="Cámara">
          <button
            className={`tool ${follow ? 'active' : ''}`}
            title={follow ? 'La cámara sigue el turno (clic para desactivar)' : 'Seguir el turno con la cámara'}
            aria-label="Seguir el turno"
            aria-pressed={follow}
            onClick={toggleFollow}
          >
            <Icon name="espadas" size={19} />
          </button>
        </div>
        {isGm && (
          <div className="tb-group" role="group" aria-label="Deshacer">
            <button className="tool" disabled={!state.undo} title={state.undo ? `Deshacer: ${state.undo} (Ctrl+Z)` : 'Nada que deshacer'} aria-label="Deshacer" onClick={() => dispatch({ type: 'history/undo' })}>
              ↶
            </button>
            <button className="tool" disabled={!state.redo} title={state.redo ? `Rehacer: ${state.redo} (Ctrl+Y)` : 'Nada que rehacer'} aria-label="Rehacer" onClick={() => dispatch({ type: 'history/redo' })}>
              ↷
            </button>
          </div>
        )}
        {isGm && (
          <div className="tb-group" role="group" aria-label="Mapa">
            <button className={`tb-labeled ${mapsOpen ? 'on' : ''}`} aria-pressed={mapsOpen} onClick={() => setMapsOpen((v) => !v)} title="Cambiar de mapa o preparar otro">
              {state.mapList?.find((m) => m.active)?.name ?? 'Mapas'} ▾
            </button>
            <button
              className={`tool ${map.vision ? 'active' : ''}`}
              title={map.vision ? 'Visión activada: cada jugador ve lo que ven sus personajes (clic para desactivar)' : 'Activar visión: las paredes tapan y solo se ve lo que ven los personajes'}
              aria-label="Visión de los personajes"
              aria-pressed={!!map.vision}
              onClick={() => dispatch({ type: 'map/update', patch: { vision: !map.vision } })}
            >
              👁
            </button>
            {map.vision && (
              <button
                className={`tool ${map.light === 'oscuridad' ? 'active' : ''}`}
                title={map.light === 'oscuridad' ? 'Está oscuro: solo se ve con luz o visión en la oscuridad (clic para que sea de día)' : 'Es de día (clic para que esté oscuro)'}
                aria-label="Oscuridad"
                aria-pressed={map.light === 'oscuridad'}
                onClick={() => dispatch({ type: 'map/update', patch: { light: map.light === 'oscuridad' ? 'dia' : 'oscuridad' } })}
              >
                {map.light === 'oscuridad' ? '☾' : '☀'}
              </button>
            )}
            <button
              className={`tool ${map.showGrid ? 'active' : ''}`}
              title={map.showGrid ? 'Ocultar grilla' : 'Mostrar grilla'}
              aria-label="Grilla"
              aria-pressed={map.showGrid}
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
              aria-pressed={map.fogEnabled}
              onClick={() => dispatch({ type: 'map/update', patch: { fogEnabled: !map.fogEnabled } })}
            >
              <Icon name="oculto" size={19} />
            </button>
            <button className={`tb-labeled ${editorOpen ? 'on' : ''}`} aria-pressed={editorOpen} onClick={() => setEditorOpen((v) => !v)}>
              <Icon name="mapa" size={18} /> Editor de mapas
            </button>
          </div>
        )}
      </div>

      {isGm && state.partyMapId && state.partyMapId !== state.mapList?.find((m) => m.active)?.id && (
        <div className="map-ui party-banner" role="status">
          Estás preparando este mapa. Los jugadores siguen en «{state.mapList?.find((m) => m.id === state.partyMapId)?.name}».
          <button className="btn tiny" onClick={() => dispatch({ type: 'maps/switch', id: state.partyMapId!, bring: false })}>
            Volver
          </button>
          <button className="btn tiny primary" onClick={() => dispatch({ type: 'maps/switch', id: state.mapList!.find((m) => m.active)!.id, bring: true })}>
            Llevar al grupo aquí
          </button>
        </div>
      )}
      {mapsOpen && isGm && <MapsMenu state={state} dispatch={dispatch} onClose={() => setMapsOpen(false)} />}

      {editorOpen && isGm && (
        <MapEditor
          state={state}
          dispatch={dispatch}
          campaignId={campaignId}
          onClose={() => setEditorOpen(false)}
          paintTerrain={tool === 'paint' ? paintTerrain : null}
          onPaintPick={(id) => {
            setPaintTerrain(id);
            setTool('paint');
          }}
          onStopPaint={() => setTool('select')}
          onPlaceProp={(id) => {
            // En 2D aparece en el centro de la vista; en 3D, en el centro del mapa
            const el = viewportRef.current;
            if (!mode3d && el) {
              const r = el.getBoundingClientRect();
              const cx = Math.floor((r.width / 2 - view.x) / view.scale / cell);
              const cy = Math.floor((r.height / 2 - view.y) / view.scale / cell);
              dispatch({ type: 'token/addProp', prop: id, x: cx, y: cy });
            } else dispatch({ type: 'token/addProp', prop: id });
          }}
        />
      )}

      <div className={`map-ui cam-dial ${editorOpen && isGm ? 'shifted' : ''}`} role="group" aria-label="Cámara">
        {mode3d && (
          <div className="dial-ring">
            <button className="d-up" onClick={() => cam('tilt', -0.15)} title="Ver más desde arriba" aria-label="Ver más desde arriba">▲</button>
            <button className="d-left" onClick={() => cam('orbit', Math.PI / 8)} title="Girar a la izquierda" aria-label="Girar a la izquierda">⟲</button>
            <button className="d-center" onClick={fit} title="Ver el mapa entero" aria-label="Ver el mapa entero">
              <Icon name="brujula" size={18} />
            </button>
            <button className="d-right" onClick={() => cam('orbit', -Math.PI / 8)} title="Girar a la derecha" aria-label="Girar a la derecha">⟳</button>
            <button className="d-down" onClick={() => cam('tilt', 0.15)} title="Ver más de lado" aria-label="Ver más de lado">▼</button>
          </div>
        )}
        <div className="dial-zoom">
          <button onClick={() => cam('zoom', 1.25)} title="Acercar" aria-label="Acercar">＋</button>
          <button onClick={() => cam('zoom', 0.8)} title="Alejar" aria-label="Alejar">−</button>
          {!mode3d && (
            <button onClick={fit} title="Ver el mapa entero" aria-label="Ver el mapa entero">
              <Icon name="brujula" size={16} />
            </button>
          )}
        </div>
      </div>

      {multi.length > 1 ? (
        <GroupBar tokens={state.tokens.filter((t) => multi.includes(t.id))} dispatch={dispatch} onClear={() => setMulti([])} />
      ) : selectedToken && card === selectedToken.id && (
        <div className="map-ui token-float">
          <div className="row">
            <strong>{selectedToken.name}</strong>
            <span className="spacer" />
            {selectedToken.ac >= 0 && !selectedToken.prop && <span className="pill">CA {selectedToken.ac}</span>}
            <button className="btn ghost tiny" onClick={() => setCard(null)} aria-label="Cerrar">
              ✕
            </button>
          </div>
          <TokenCard state={state} token={selectedToken} dispatch={dispatch} />
        </div>
      )}
      {menu?.kind === 'token' && (() => {
        const t = state.tokens.find((x) => x.id === menu.id);
        return t ? <TokenMenu state={state} token={t} x={menu.x} y={menu.y} dispatch={dispatch} onClose={() => setMenu(null)} onOpen={() => {
          setSelected(t.id);
          setCard(t.id);
        }} onCenter={() => panTo(t)} /> : null;
      })()}
      {menu?.kind === 'wall' && (() => {
        const w = map.walls?.find((x) => x.id === menu.id);
        return w ? <DoorMenu wall={w} x={menu.x} y={menu.y} dispatch={dispatch} onClose={() => setMenu(null)} /> : null;
      })()}

      {!mode3d && throws.length > 0 && (
        <Suspense fallback={null}>
          <DiceOverlay events={throws} onSettled={onDiceSettled} />
        </Suspense>
      )}
      {fx.length > 0 && (
        <div key={fx[fx.length - 1].id} className="spell-banner" role="status" style={{ ['--spell' as string]: fx[fx.length - 1].color }}>
          {fx[fx.length - 1].by} lanza <b>{fx[fx.length - 1].name}</b>
        </div>
      )}
      {banner && (
        <div key={banner.id} className={`dice-banner ${banner.crit ?? ''}`} role="status">
          <span className="db-who">
            {banner.label.includes(':') ? banner.label : banner.label ? `${banner.by} · ${banner.label}` : banner.by}
          </span>
          <span className="db-total">{banner.total}</span>
          {banner.crit === 'hit' && <span className="db-crit">¡Crítico!</span>}
          {banner.crit === 'miss' && <span className="db-crit">Pifia</span>}
        </div>
      )}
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
  left,
  aim,
  multi,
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
  left: number | null; // pies que le quedan; null = sin límite
  aim?: 'ok' | 'no' | 'picked' | null;
  multi?: boolean;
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
      className={`token kind-${t.kind} ${isTurn ? 'turn' : ''} ${selected ? 'selected' : ''} ${dragging ? 'dragging' : ''} ${down ? 'down' : ''} ${t.hidden ? 'hidden-token' : ''} ${aim ? `aim-${aim}` : ''} ${multi ? 'multi' : ''}`}
      style={{ left: x * cell, top: y * cell, width: px, height: px, ['--c' as string]: t.color }}
      title={t.name}
    >
      <div className="token-face" style={t.imageUrl ? { backgroundImage: `url("${t.imageUrl}")` } : undefined}>
        {!t.imageUrl && <Icon name={icon} size={px * 0.58} />}
      </div>
      {number && <span className="token-num">{number}</span>}
      {dragging && moved > 0 && (
        <span className={`token-moved ${left !== null && moved > left ? 'over' : ''}`}>
          {left !== null ? `${moved} de ${left} pies` : `${moved} pies · ${(moved * 0.3).toLocaleString('es', { maximumFractionDigits: 1 })} m`}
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
