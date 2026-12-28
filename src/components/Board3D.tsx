// Tablero en 3D con three.js: el mapa es una superficie sobre una mesa de madera,
// las fichas son miniaturas (peana + medallón) y la niebla son bloques oscuros.
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { CampaignView, DiceEvent, Ping, SpellFx, Token } from '../../shared/types.ts';
import { SpellEffects3D } from '../three/spellFx.ts';
import { Zones3D } from '../three/zones.ts';
import { DiceTable, prefersReducedMotion } from '../three/dice.ts';
import { brushArea, lineCells } from '../lib/terrainPaint.ts';
import { updateFigures } from '../three/gltfCharacters.ts';
import { dragLimit, moveCost } from '../../shared/turns.ts';
import { PROP_BY_ID } from '../../shared/props.ts';
import { aimPick, aimPlace, getAim, useAim } from '../lib/aim.ts';
import { areaCells } from '../../shared/areas.ts';
import { lightOf } from '../../shared/traps.ts';
import type { Dark, FogStroke } from '../lib/fogCells.ts';
import type { LivePop } from '../lib/useCampaign.ts';

import { brokenPortraits, createToken, disposeObject, disposeToken, drawMedallion, loadImage, type MedallionSpec, modelFor, numberSprite, specKey, type TokenObj } from '../three/tokens.ts';

export type Tool3D = 'select' | 'ruler' | 'reveal' | 'hide' | 'ping' | 'paint' | 'erase' | 'wall' | 'door' | 'trap' | 'room';

export interface Board3DProps {
  state: CampaignView;
  tokens: Token[]; // fichas visibles para este usuario
  icons: Record<string, string>; // id de ficha -> nombre de ícono
  tool: Tool3D;
  brush: number;
  selected: string | null;
  pings: (Ping & { id: number })[];
  panRequest: { x: number; y: number; n: number } | null;
  resetRequest: number;
  paint: { canvas: HTMLCanvasElement | null; v: number };
  onPaintStart: (x: number, y: number, erase: boolean) => void;
  onPaintMove: (x: number, y: number) => void;
  onPaintEnd: () => void;
  camCommand: { op: 'orbit' | 'tilt' | 'zoom'; v: number; n: number } | null;
  canControl: (t: Token) => boolean;
  onSelect: (id: string | null) => void;
  onMove: (id: string, x: number, y: number, force: boolean) => void;
  onPing: (x: number, y: number) => void;
  onFog: (cells: string[], reveal: boolean) => void;
  /** Tiradas públicas recientes: sus dados ruedan sobre la mesa. */
  dice: DiceEvent[];
  onDiceSettled: (ev: DiceEvent) => void;
  fx: (SpellFx & { id: string })[];
  /** Acceso directo para arrastrar fichas desde las listas. */
  dropRef: MutableRefObject<DropApi | null>;
  /** Qué tan oscura se ve cada casilla. */
  dark: (key: string, stroke?: FogStroke | null) => Dark;
  pops: LivePop[];
  /** Casillas en penumbra, de las que están a la vista. */
  dim: Set<string>;
  onStamp: (x: number, y: number) => void;
  onDoor: (id: string, x: number, y: number) => void;
  onWall: (from: [number, number], to: [number, number], door: boolean) => void;
  onMenu: (kind: 'token' | 'wall' | 'trap', id: string, x: number, y: number) => void;
}

const trapTextures = new Map<string, THREE.CanvasTexture>();
/** Marca de trampa en el suelo: marco a trazos y tres púas. */
function trapTexture(color: string): THREE.CanvasTexture {
  const old = trapTextures.get(color);
  if (old) return old;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d')!;
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.fillRect(4, 4, 120, 120);
  g.strokeStyle = g.fillStyle = color;
  g.lineWidth = 6;
  g.setLineDash([16, 10]);
  g.strokeRect(7, 7, 114, 114);
  for (const x of [38, 64, 90]) {
    g.beginPath();
    g.moveTo(x - 13, 92);
    g.lineTo(x, x === 64 ? 30 : 46);
    g.lineTo(x + 13, 92);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  trapTextures.set(color, tex);
  return tex;
}
export interface DropApi {
  cellAt: (clientX: number, clientY: number) => [number, number] | null;
  /** Resalta las casillas donde caería, o nada. */
  hint: (at: { x: number; y: number; size: number } | null) => void;
}

// ---------- Componente ----------

export default function Board3D(props: Board3DProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const diceRef = useRef<DiceTable | null>(null);
  const fxRef = useRef<SpellEffects3D | null>(null);
  const zonesRef = useRef<Zones3D | null>(null);
  const showAreaRef = useRef<() => void>(() => {});
  const aim = useAim();

  // Objetos de three.js que viven mientras el componente esté montado
  const world = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    ground: THREE.Mesh;
    boardGroup: THREE.Group;
    tokenGroup: THREE.Group;
    fogMesh: THREE.InstancedMesh | null;
    dimMesh: THREE.Group | null;
    wallGroup: THREE.Group;
    trapGroup: THREE.Group;
    lamps: THREE.PointLight[];
    sky: THREE.HemisphereLight;
    areaMesh: THREE.Mesh;
    hover: { x: number; y: number } | null;
    rightDown: { x: number; y: number } | null;
    tokens: Map<string, TokenObj>;
    turnRing: THREE.Mesh;
    selRing: THREE.Mesh;
    brushMesh: THREE.Mesh;
    rulerLine: THREE.Line;
    pingObjs: Map<number, { mesh: THREE.Mesh; born: number }>;
    sun: THREE.DirectionalLight;
    panAnim: { from: THREE.Vector3; to: THREE.Vector3; start: number } | null;
    drag:
      | { kind: 'token'; id: string; offX: number; offY: number; cellX: number; cellY: number; startX: number; startY: number; moved: boolean }
      | { kind: 'ruler'; from: [number, number]; to: [number, number] }
      | { kind: 'fog'; cells: Set<string>; reveal: boolean; last: [number, number] }
      | { kind: 'paint'; last: [number, number] }
      | { kind: 'wall'; from: [number, number]; to: [number, number]; door: boolean }
      | null;
    ruler: { from: [number, number]; to: [number, number] } | null;
    labels: { text: string; pos: THREE.Vector3; cls: string }[];
  } | null>(null);

  // ---------- Montaje ----------
  useEffect(() => {
    const host = hostRef.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#120c08');
    scene.fog = new THREE.Fog('#120c08', 40, 140);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 600);

    const sky = new THREE.HemisphereLight('#ffeed8', '#3a2a1e', 1.25);
    scene.add(sky);
    const sun = new THREE.DirectionalLight('#ffe0b0', 2.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    scene.add(sun, sun.target);

    const boardGroup = new THREE.Group();
    const tokenGroup = new THREE.Group();
    scene.add(boardGroup, tokenGroup);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: '#4a3f33', roughness: 0.95 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    boardGroup.add(ground);

    const ringMat = (color: string, opacity = 1) =>
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
    const turnRing = new THREE.Mesh(new THREE.RingGeometry(0.47, 0.56, 48), ringMat('#e3b45a'));
    turnRing.rotation.x = -Math.PI / 2;
    turnRing.visible = false;
    const selRing = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.55, 48), ringMat('#fff6dc', 0.9));
    selRing.rotation.x = -Math.PI / 2;
    selRing.visible = false;
    const brushMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ringMat('#e3b45a', 0.35));
    brushMesh.rotation.x = -Math.PI / 2;
    brushMesh.visible = false;
    const rulerLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineDashedMaterial({ color: '#c0392b', dashSize: 0.35, gapSize: 0.2, depthTest: false }),
    );
    rulerLine.visible = false;
    rulerLine.renderOrder = 10;
    scene.add(turnRing, selRing, brushMesh, rulerLine);
    const wallGroup = new THREE.Group();
    scene.add(wallGroup);
    const trapGroup = new THREE.Group();
    scene.add(trapGroup);
    // Área del conjuro que se está apuntando
    const areaMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#ff9a3c', transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide }));
    areaMesh.renderOrder = 9;
    areaMesh.visible = false;
    scene.add(areaMesh);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.screenSpacePanning = false;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.minDistance = 3;
    controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };

    world.current = {
      renderer, scene, camera, controls, ground, boardGroup, tokenGroup, fogMesh: null, dimMesh: null, wallGroup, trapGroup, lamps: [], sky, areaMesh, hover: null, rightDown: null, tokens: new Map(),
      turnRing, selRing, brushMesh, rulerLine, pingObjs: new Map(), sun, panAnim: null, drag: null, ruler: null, labels: [],
    };

    const resize = () => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    // ---------- Interacción ----------
    const reachMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#7fe0c8', transparent: true, opacity: 0.24, depthWrite: false }));
    reachMesh.rotation.x = -Math.PI / 2;
    reachMesh.visible = false;
    scene.add(reachMesh);
    const dropMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ffd879', transparent: true, opacity: 0.6, depthWrite: false }));
    dropMesh.rotation.x = -Math.PI / 2;
    dropMesh.visible = false;
    scene.add(dropMesh);
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const setRay = (e: { clientX: number; clientY: number }) => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
    };
    const groundPoint = () => raycaster.ray.intersectPlane(groundPlane, new THREE.Vector3());
    const cellAt = (p: THREE.Vector3 | null): [number, number] | null => {
      const { cols, rows } = propsRef.current.state.map;
      if (!p) return null;
      return [Math.max(0, Math.min(cols - 1, Math.floor(p.x))), Math.max(0, Math.min(rows - 1, Math.floor(p.z)))];
    };
    propsRef.current.dropRef.current = {
      cellAt: (clientX, clientY) => {
        setRay({ clientX, clientY });
        return cellAt(groundPoint());
      },
      hint: (at) => {
        dropMesh.visible = !!at;
        if (!at) return;
        dropMesh.scale.set(at.size, at.size, 1);
        dropMesh.position.set(at.x + at.size / 2, 0.03, at.y + at.size / 2);
      },
    };
    const brushCells = (cx: number, cy: number) => {
      const { cols, rows } = propsRef.current.state.map;
      return brushArea(cx, cy, propsRef.current.brush, cols, rows);
    };

    const tokenUnder = () => {
      const hits = raycaster.intersectObjects(world.current!.tokenGroup.children, true).filter((h) => h.object.visible);
      let hitObj: THREE.Object3D | null = hits[0]?.object ?? null;
      while (hitObj && !hitObj.userData.tokenId) hitObj = hitObj.parent;
      return hitObj?.userData.tokenId as string | undefined;
    };
    const showArea = () => {
      const w = world.current!;
      const aim = getAim();
      const at = aim?.area ? (aim.at ?? w.hover) : null;
      if (!aim?.area || !at) {
        areaMesh.visible = false;
        return;
      }
      const p = propsRef.current;
      const from = aim.area.from === 'yo' && aim.from ? p.tokens.find((t) => t.id === aim.from) : undefined;
      const v: number[] = [];
      for (const [x, y] of areaCells(aim.area, from ?? null, at, p.state.map)) v.push(x, 0.05, y, x, 0.05, y + 1, x + 1, 0.05, y + 1, x, 0.05, y, x + 1, 0.05, y + 1, x + 1, 0.05, y);
      areaMesh.geometry.dispose();
      areaMesh.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      (areaMesh.material as THREE.MeshBasicMaterial).opacity = aim.at ? 0.5 : 0.3;
      areaMesh.visible = true;
    };
    showAreaRef.current = showArea;
    const onDown = (e: PointerEvent) => {
      const w = world.current!;
      const p = propsRef.current;
      if (e.button === 2) w.rightDown = { x: e.clientX, y: e.clientY };
      if (e.button !== 0) return; // derecho = girar, central = zoom (OrbitControls)
      setRay(e);
      const gp = groundPoint();
      const cell = cellAt(gp);
      const aim = p.tool === 'select' && !e.altKey ? getAim() : null;
      if (aim) {
        if (aim.area) {
          if (gp) aimPlace({ x: gp.x, y: gp.z });
          return;
        }
        const id = tokenUnder();
        if (id && aim.ok.has(id)) {
          controls.enabled = false;
          aimPick(id);
          return;
        }
        if (!id) return;
      }
      if ((p.tool === 'trap' || p.tool === 'room') && p.state.me.isGm && cell) {
        controls.enabled = false;
        p.onStamp(cell[0], cell[1]);
        return;
      }
      if ((p.tool === 'wall' || p.tool === 'door') && p.state.me.isGm && gp) {
        controls.enabled = false;
        const c: [number, number] = [Math.max(0, Math.min(p.state.map.cols, Math.round(gp.x))), Math.max(0, Math.min(p.state.map.rows, Math.round(gp.z)))];
        w.drag = { kind: 'wall', from: c, to: c, door: p.tool === 'door' };
        return;
      }
      if (p.tool === 'select') {
        const door = raycaster.intersectObjects(w.wallGroup.children, false).find((h) => h.object.userData.door)?.object.userData.wallId as string | undefined;
        if (door && !tokenUnder()) {
          controls.enabled = false;
          p.onDoor(door, e.clientX, e.clientY);
          return;
        }
        const trap = raycaster.intersectObjects(w.trapGroup.children, false)[0]?.object.userData.trapId as string | undefined;
        if (trap && !e.altKey && !tokenUnder()) {
          controls.enabled = false;
          p.onMenu('trap', trap, e.clientX, e.clientY);
          return;
        }
      }
      if (p.tool === 'ping' || e.altKey) {
        if (gp) p.onPing(gp.x, gp.z);
        controls.enabled = false;
        return;
      }
      if (p.tool === 'ruler' && cell) {
        controls.enabled = false;
        w.ruler = null;
        w.drag = { kind: 'ruler', from: cell, to: cell };
        return;
      }
      if ((p.tool === 'reveal' || p.tool === 'hide') && p.state.me.isGm && cell) {
        controls.enabled = false;
        w.drag = { kind: 'fog', cells: new Set(brushCells(cell[0], cell[1])), reveal: p.tool === 'reveal', last: [cell[0], cell[1]] };
        return;
      }
      if ((p.tool === 'paint' || p.tool === 'erase') && p.state.me.isGm && cell) {
        controls.enabled = false;
        w.drag = { kind: 'paint', last: cell };
        p.onPaintStart(cell[0], cell[1], p.tool === 'erase');
        return;
      }
      // ¿Ficha bajo el cursor?
      const id = tokenUnder();
      if (id) {
        const t = p.tokens.find((x) => x.id === id);
        p.onSelect(id);
        if (t && p.canControl(t) && cell) {
          controls.enabled = false;
          const lim = dragLimit(p.state, t);
          reachMesh.visible = !!lim;
          if (lim) {
            const { cols, rows } = p.state.map;
            const x0 = Math.max(0, t.x - lim.cells);
            const y0 = Math.max(0, t.y - lim.cells);
            const x1 = Math.min(cols, t.x + t.size + lim.cells);
            const y1 = Math.min(rows, t.y + t.size + lim.cells);
            reachMesh.scale.set(x1 - x0, y1 - y0, 1);
            reachMesh.position.set((x0 + x1) / 2, 0.02, (y0 + y1) / 2);
          }
          w.drag = { kind: 'token', id, offX: cell[0] - t.x, offY: cell[1] - t.y, cellX: t.x, cellY: t.y, startX: t.x, startY: t.y, moved: false };
          renderer.domElement.setPointerCapture(e.pointerId);
        }
        return;
      }
      p.onSelect(null);
    };

    const onMove = (e: PointerEvent) => {
      const w = world.current!;
      const p = propsRef.current;
      setRay(e);
      const gpm = groundPoint();
      const cell = cellAt(gpm);
      if (getAim()?.area && gpm) {
        const h = { x: Math.round(gpm.x * 2) / 2, y: Math.round(gpm.z * 2) / 2 };
        if (!w.hover || w.hover.x !== h.x || w.hover.y !== h.y) {
          w.hover = h;
          showArea();
        }
      }
      if (w.drag?.kind === 'wall' && gpm) {
        const { cols, rows } = p.state.map;
        w.drag.to = [Math.max(0, Math.min(cols, Math.round(gpm.x))), Math.max(0, Math.min(rows, Math.round(gpm.z)))];
        return;
      }
      // Cursor del pincel de niebla
      if ((p.tool === 'reveal' || p.tool === 'hide' || p.tool === 'paint' || p.tool === 'erase') && p.state.me.isGm && cell) {
        const s = p.brush;
        const rr = Math.floor((s - 1) / 2);
        brushMesh.visible = true;
        brushMesh.scale.set(s, s, 1);
        brushMesh.position.set(cell[0] - rr + s / 2, 0.62, cell[1] - rr + s / 2);
      } else brushMesh.visible = false;
      if (!w.drag || !cell) return;
      if (w.drag.kind === 'token') {
        const t = p.tokens.find((x) => x.id === (w.drag as { id: string }).id);
        const size = t?.size ?? 1;
        const { cols, rows } = p.state.map;
        const nx = Math.max(0, Math.min(cols - size, cell[0] - w.drag.offX));
        const ny = Math.max(0, Math.min(rows - size, cell[1] - w.drag.offY));
        if (nx !== w.drag.cellX || ny !== w.drag.cellY) {
          w.drag.cellX = nx;
          w.drag.cellY = ny;
          w.drag.moved = true;
          const obj = w.tokens.get(w.drag.id);
          if (obj) obj.target.set(nx + size / 2, 0, ny + size / 2);
        }
      } else if (w.drag.kind === 'ruler') {
        w.drag.to = cell;
      } else if (w.drag.kind === 'paint') {
        if (cell[0] !== w.drag.last[0] || cell[1] !== w.drag.last[1]) {
          w.drag.last = cell;
          p.onPaintMove(cell[0], cell[1]);
        }
      } else if (w.drag.kind === 'fog') {
        if (cell[0] !== w.drag.last[0] || cell[1] !== w.drag.last[1]) {
          for (const [x, y] of lineCells(w.drag.last[0], w.drag.last[1], cell[0], cell[1])) for (const c of brushCells(x, y)) w.drag.cells.add(c);
          w.drag.last = [cell[0], cell[1]];
          rebuildFog(w.drag);
        }
      }
    };

    const onUp = (e: PointerEvent) => {
      const w = world.current!;
      const p = propsRef.current;
      controls.enabled = true;
      reachMesh.visible = false;
      // Clic derecho sin arrastrar: menú de la ficha o la pared
      const rd = w.rightDown;
      w.rightDown = null;
      if (e.button === 2 && rd && Math.hypot(e.clientX - rd.x, e.clientY - rd.y) < 6) {
        setRay(e);
        const id = tokenUnder();
        if (id) p.onMenu('token', id, e.clientX, e.clientY);
        else {
          const wall = raycaster.intersectObjects(w.wallGroup.children, false)[0]?.object.userData.wallId as string | undefined;
          if (wall) p.onMenu('wall', wall, e.clientX, e.clientY);
        }
      }
      const d = w.drag;
      w.drag = null;
      if (!d) return;
      if (d.kind === 'wall' && (d.from[0] !== d.to[0] || d.from[1] !== d.to[1])) p.onWall(d.from, d.to, d.door);
      if (d.kind === 'token' && d.moved) {
        // Vuelve a su sitio hasta que la mesa acepte el movimiento (puede no alcanzarle)
        const obj = w.tokens.get(d.id);
        if (obj) obj.target.set(d.startX + obj.size / 2, 0, d.startY + obj.size / 2);
        p.onMove(d.id, d.cellX, d.cellY, e.shiftKey);
      }
      if (d.kind === 'ruler') w.ruler = { from: d.from, to: d.to };
      if (d.kind === 'fog') p.onFog([...d.cells], d.reveal);
      if (d.kind === 'paint') p.onPaintEnd();
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && world.current) world.current.ruler = null;
    };

    const el = renderer.domElement;
    // Se registra antes que OrbitControls no es posible (ya está creado), así que usamos captura
    el.addEventListener('pointerdown', onDown, { capture: true });
    el.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('keydown', onKey);
    el.addEventListener('contextmenu', (e) => e.preventDefault());

    // Dados de las tiradas públicas, sobre la mesa
    fxRef.current = new SpellEffects3D(scene);
    zonesRef.current = new Zones3D(scene);
    diceRef.current = new DiceTable(scene, (ev) => propsRef.current.onDiceSettled(ev));

    // ---------- Bucle de render ----------
    let raf = 0;
    const clock = new THREE.Clock();
    const tmp = new THREE.Vector3();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const w = world.current!;
      const p = propsRef.current;
      // Animación de centrado
      if (w.panAnim) {
        const k = Math.min(1, (now - w.panAnim.start) / 450);
        const e = 1 - Math.pow(1 - k, 3);
        tmp.lerpVectors(w.panAnim.from, w.panAnim.to, e);
        const delta = tmp.clone().sub(controls.target);
        controls.target.add(delta);
        camera.position.add(delta);
        if (k >= 1) w.panAnim = null;
      }
      controls.update();
      const dt = clock.getDelta();
      updateFigures(dt);
      diceRef.current?.update(dt, now);
      fxRef.current?.update(now);
      zonesRef.current?.update(now, (id) => w.tokens.get(id)?.group.position);

      // Las fichas se deslizan hacia su casilla
      for (const obj of w.tokens.values()) obj.group.position.lerp(obj.target, 0.25);

      // Anillos de turno y selección
      const turnId = p.state.combat.active ? p.state.combat.turnTokenId : null;
      const turnObj = turnId ? w.tokens.get(turnId) : undefined;
      turnRing.visible = !!turnObj;
      if (turnObj) {
        turnRing.position.set(turnObj.group.position.x, 0.02, turnObj.group.position.z);
        const pulse = 1 + Math.sin(now / 260) * 0.06;
        turnRing.scale.setScalar(turnObj.size * pulse);
      }
      const selObj = p.selected ? w.tokens.get(p.selected) : undefined;
      selRing.visible = !!selObj;
      if (selObj) {
        selRing.position.set(selObj.group.position.x, 0.025, selObj.group.position.z);
        selRing.scale.setScalar(selObj.size);
      }

      // Pings
      for (const [id, po] of w.pingObjs) {
        const age = (now - po.born) / 1600;
        if (age >= 1) {
          scene.remove(po.mesh);
          po.mesh.geometry.dispose();
          (po.mesh.material as THREE.Material).dispose();
          w.pingObjs.delete(id);
          continue;
        }
        po.mesh.scale.setScalar(0.4 + age * 2.2);
        (po.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - age;
      }

      // Regla
      const r = w.drag?.kind === 'ruler' ? w.drag : w.ruler;
      if (w.drag?.kind === 'wall') {
        const d = w.drag;
        rulerLine.geometry.setFromPoints([new THREE.Vector3(d.from[0], 0.6, d.from[1]), new THREE.Vector3(d.to[0], 0.6, d.to[1])]);
        rulerLine.computeLineDistances();
        rulerLine.visible = true;
      }
      const labels: { text: string; pos: THREE.Vector3; cls: string }[] = [];
      if (r) {
        const a = new THREE.Vector3(r.from[0] + 0.5, 0.08, r.from[1] + 0.5);
        const b = new THREE.Vector3(r.to[0] + 0.5, 0.08, r.to[1] + 0.5);
        rulerLine.geometry.setFromPoints([a, b]);
        rulerLine.computeLineDistances();
        rulerLine.visible = true;
        const sq = Math.max(Math.abs(r.to[0] - r.from[0]), Math.abs(r.to[1] - r.from[1]));
        const ft = sq * p.state.map.feetPerCell;
        labels.push({ text: `${ft} pies · ${(ft * 0.3).toLocaleString('es', { maximumFractionDigits: 1 })} m`, pos: b, cls: 'l3d-ruler' });
      } else if (w.drag?.kind !== 'wall') rulerLine.visible = false;

      // Etiquetas: nombre de la ficha seleccionada / en turno, distancia al arrastrar
      if (w.drag?.kind === 'token' && w.drag.moved) {
        const obj = w.tokens.get(w.drag.id);
        const dt = p.tokens.find((x) => x.id === (w.drag as { id: string }).id);
        const ft = dt ? moveCost(p.state, dt, w.drag.cellX - w.drag.startX, w.drag.cellY - w.drag.startY) : 0;
        const lim = dt && dragLimit(p.state, dt);
        if (obj) labels.push({ text: lim ? `${ft} de ${lim.feet} pies${ft > lim.feet ? ' ✕' : ''}` : `${ft} pies · ${(ft * 0.3).toLocaleString('es', { maximumFractionDigits: 1 })} m`, pos: obj.group.position.clone().setY(obj.size * 1.75), cls: 'l3d-move' });
      }
      for (const id of new Set([p.selected, turnId])) {
        if (w.drag?.kind === 'token' && w.drag.moved && w.drag.id === id) continue; // ya lleva la distancia
        const obj = id ? w.tokens.get(id) : undefined;
        const t = id ? p.tokens.find((x) => x.id === id) : undefined;
        if (obj && t) labels.push({ text: t.name, pos: obj.group.position.clone().setY(obj.size * 1.5 + 0.1), cls: 'l3d-name' });
      }
      // Daño, curación y fallos que suben sobre las fichas
      const nowMs = Date.now();
      for (const pp of p.pops) {
        const obj = w.tokens.get(pp.id);
        const age = (nowMs - pp.born) / 1800;
        if (!obj || age < 0 || age > 1) continue;
        labels.push({ text: pp.text, pos: obj.group.position.clone().setY(obj.size * 1.6 + 0.3 + age * 0.8), cls: `l3d-pop pop ${pp.kind}` });
      }
      renderLabels(labels);

      // Tapado por otra vista (celular): los dados siguen su curso, pero no se dibuja
      if (host.checkVisibility?.({ visibilityProperty: true }) !== false) renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);

    const renderLabels = (labels: { text: string; pos: THREE.Vector3; cls: string }[]) => {
      const box = labelRef.current;
      if (!box) return;
      while (box.children.length < labels.length) box.appendChild(document.createElement('span'));
      const W = host.clientWidth;
      const H = host.clientHeight;
      [...box.children].forEach((child, i) => {
        const span = child as HTMLSpanElement;
        const l = labels[i];
        if (!l) {
          span.style.display = 'none';
          return;
        }
        const v = l.pos.clone().project(camera);
        if (v.z > 1) {
          span.style.display = 'none';
          return;
        }
        span.style.display = '';
        span.className = `l3d ${l.cls}`;
        if (span.textContent !== l.text) span.textContent = l.text;
        span.style.transform = `translate(${((v.x + 1) / 2) * W}px, ${((1 - v.y) / 2) * H}px) translate(-50%, -100%)`;
      });
    };

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener('pointerdown', onDown, { capture: true });
      el.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', onKey);
      controls.dispose();
      fxRef.current?.dispose();
      fxRef.current = null;
      zonesRef.current?.dispose();
      zonesRef.current = null;
      diceRef.current?.dispose();
      diceRef.current = null;
      disposeObject(scene);
      renderer.dispose();
      host.removeChild(renderer.domElement);
      world.current = null;
    };
  }, []);

  // Lanza los dados de cada tirada pública nueva donde está mirando la cámara
  useEffect(() => {
    const w = world.current;
    const table = diceRef.current;
    if (!w || !table) return;
    table.sync(props.dice, () => {
      const target = w.controls.target.clone().setY(0);
      const toCam = w.camera.position.clone().sub(target);
      const dist = toCam.length();
      const size = THREE.MathUtils.clamp(dist * 0.05, 0.4, 1.8);
      return {
        center: target,
        size,
        spread: size * 2.6,
        fromAzimuth: Math.atan2(toCam.z, toCam.x) + (Math.random() - 0.5) * 1.2, // desde el lado del jugador
        viewDir: toCam.clone().negate().normalize(),
        reduced: prefersReducedMotion(),
      };
    });
  }, [props.dice]);

  // ---------- Tablero: suelo, grilla, mesa y marco ----------
  const { map } = props.state;
  useEffect(() => {
    const w = world.current!;
    const { cols, rows } = map;
    // Limpia lo anterior salvo el suelo
    for (const child of [...w.boardGroup.children]) {
      if (child === w.ground) continue;
      w.boardGroup.remove(child);
      (child as THREE.Mesh).geometry?.dispose();
    }
    w.ground.scale.set(cols, rows, 1);
    w.ground.position.set(cols / 2, 0, rows / 2);
    const mat = w.ground.material as THREE.MeshStandardMaterial;
    if (map.background) {
      new THREE.TextureLoader().load(map.background, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = w.renderer.capabilities.getMaxAnisotropy();
        if (map.bgTile) {
          tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
          tex.repeat.set(cols / map.bgTile, rows / map.bgTile);
        }
        mat.map?.dispose();
        mat.map = tex;
        mat.color.set('#ffffff');
        mat.needsUpdate = true;
      });
    } else {
      mat.map?.dispose();
      mat.map = null;
      mat.color.set('#4a3f33');
      mat.needsUpdate = true;
    }

    // Mesa de madera bajo el mapa
    const tableTex = new THREE.TextureLoader().load('/textures/taberna.jpg', (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set((cols + 40) / 6, (rows + 40) / 6);
    });
    const table = new THREE.Mesh(
      new THREE.PlaneGeometry(cols + 40, rows + 40),
      new THREE.MeshStandardMaterial({ map: tableTex, color: '#9a7f66', roughness: 0.9 }),
    );
    table.rotation.x = -Math.PI / 2;
    table.position.set(cols / 2, -0.25, rows / 2);
    table.receiveShadow = true;
    w.boardGroup.add(table);

    // Marco del tablero (el mapa es una losa con grosor)
    const slab = new THREE.Mesh(new THREE.BoxGeometry(cols + 0.3, 0.25, rows + 0.3), new THREE.MeshStandardMaterial({ color: '#2a1e16', roughness: 0.8 }));
    slab.position.set(cols / 2, -0.126, rows / 2);
    slab.castShadow = true;
    slab.receiveShadow = true;
    w.boardGroup.add(slab);

    if (map.showGrid) {
      // Tiras finas en vez de líneas de 1 px: se ven claras de cerca y de lejos. La sombra ancha da contraste en suelos claros
      const strips = (half: number, y: number, color: string, opacity: number) => {
        const v: number[] = [];
        const quad = (x0: number, z0: number, x1: number, z1: number) => v.push(x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0);
        for (let x = 0; x <= cols; x++) quad(x - half, 0, x + half, rows);
        for (let z = 0; z <= rows; z++) quad(0, z - half, cols, z + half);
        const mesh = new THREE.Mesh(
          new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2 }),
        );
        mesh.renderOrder = 1;
        w.boardGroup.add(mesh);
      };
      strips(0.04, 0.012, '#0a0604', 0.3);
      strips(0.02, 0.014, '#ffffff', 0.78);
    }

    // Sol y sombras ajustados al tamaño del mapa
    const span = Math.max(cols, rows);
    w.sun.position.set(cols * 0.2, span * 0.9, rows * 0.15);
    w.sun.target.position.set(cols / 2, 0, rows / 2);
    const sc = w.sun.shadow.camera;
    sc.left = -span * 0.8;
    sc.right = span * 0.8;
    sc.top = span * 0.8;
    sc.bottom = -span * 0.8;
    sc.far = span * 3;
    sc.updateProjectionMatrix();
    w.controls.maxDistance = span * 2.2;
    w.scene.fog = new THREE.Fog('#120c08', span * 1.4, span * 3.2);
  }, [map.background, map.bgTile, map.cols, map.rows, map.showGrid]);

  // ---------- Terreno pintado (capa sobre el suelo) ----------
  useEffect(() => {
    const w = world.current!;
    let mesh = w.scene.getObjectByName('paint') as THREE.Mesh | undefined;
    if (!props.paint.canvas) {
      if (mesh) mesh.visible = false;
      return;
    }
    if (!mesh) {
      mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }),
      );
      mesh.name = 'paint';
      mesh.rotation.x = -Math.PI / 2;
      mesh.receiveShadow = true;
      w.scene.add(mesh);
    }
    const tex = new THREE.CanvasTexture(props.paint.canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = w.renderer.capabilities.getMaxAnisotropy();
    const mat = mesh.material as THREE.MeshStandardMaterial;
    mat.map?.dispose();
    mat.map = tex;
    mat.needsUpdate = true;
    mesh.scale.set(map.cols, map.rows, 1);
    mesh.position.set(map.cols / 2, 0.002, map.rows / 2);
    mesh.visible = true;
  }, [props.paint.v, map.cols, map.rows]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- Encuadre inicial / "ver el mapa entero" ----------
  useEffect(() => {
    const w = world.current!;
    const { cols, rows } = map;
    const span = Math.max(cols, rows);
    w.controls.target.set(cols / 2, 0, rows / 2);
    w.camera.position.set(cols / 2, span * 0.5, rows / 2 + span * 0.78);
    w.controls.update();
  }, [props.resetRequest, map.cols, map.rows]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- Centrar en una ficha ----------
  useEffect(() => {
    const w = world.current;
    if (!w || !props.panRequest) return;
    w.panAnim = { from: w.controls.target.clone(), to: new THREE.Vector3(props.panRequest.x, 0, props.panRequest.y), start: performance.now() };
  }, [props.panRequest]);

  // ---------- Retratos que no cargan: se cambia el medallón por la miniatura ----------
  const [brokenCount, setBrokenCount] = useState(0);
  useEffect(() => {
    let alive = true;
    for (const { imageUrl } of props.tokens) {
      if (!imageUrl || brokenPortraits.has(imageUrl)) continue;
      loadImage(imageUrl).catch(() => {
        brokenPortraits.add(imageUrl);
        if (alive) setBrokenCount(brokenPortraits.size);
      });
    }
    return () => {
      alive = false;
    };
  }, [props.tokens]);

  // ---------- Fichas ----------
  useEffect(() => {
    const w = world.current!;
    const seen = new Set<string>();
    for (const t of props.tokens) {
      seen.add(t.id);
      const spec: MedallionSpec = {
        color: t.color,
        icon: props.icons[t.id] ?? 'pnj',
        imageUrl: t.imageUrl,
        number: /\s(\d+)$/.exec(t.name)?.[1] ?? '',
        down: t.hp === 0,
        monster: t.kind === 'monster',
      };
      let obj = w.tokens.get(t.id);
      if (!obj || obj.size !== t.size) {
        if (obj) disposeToken(w, obj, t.id);
        obj = createToken(t, spec);
        w.tokenGroup.add(obj.group);
        w.tokens.set(t.id, obj);
      }
      // Miniatura 3D (o medallión si la ficha tiene retrato propio)
      const mk = modelFor(t, props.state.characters);
      const modelKey = mk?.key ?? '';
      if (modelKey !== obj.modelKey) {
        if (obj.model) {
          obj.group.remove(obj.model);
          disposeObject(obj.model);
        }
        obj.model = mk ? mk.build() : null;
        if (obj.model) {
          // Figuras algo mayores que su casilla; atrezo procedural 1×1 por tamaño; glTF ya viene ajustado a su tamaño por defecto
          const def = t.prop ? PROP_BY_ID.get(t.prop) : undefined;
          obj.model.scale.setScalar(!t.prop ? t.size * 1.35 : def?.model ? t.size / def.size : t.size);
          obj.model.traverse((o) => (o.userData.tokenId = t.id));
          obj.group.add(obj.model);
        }
        obj.modelKey = modelKey;
        obj.key = '';
      }
      const isProp = !!t.prop;
      obj.sprite.visible = obj.post.visible = !obj.model;
      obj.base.visible = !isProp;
      if (obj.model) {
        const down = !isProp && t.hp === 0;
        // Las figuras animadas se tumban solas (animación Lie_Idle); las procedurales se giran
        const animated = typeof obj.model.userData.setDown === 'function';
        if (animated) obj.model.userData.setDown(down);
        const lay = down && !animated;
        obj.model.rotation.set(lay ? -Math.PI / 2 : 0, -(t.rotation ?? 0) * (Math.PI / 2), 0, 'YXZ');
        obj.model.position.y = isProp ? 0 : lay ? 0.12 + 0.17 * t.size : 0.12;
      }
      // Número para distinguir criaturas repetidas
      if (spec.number !== obj.numText) {
        if (obj.num) {
          obj.group.remove(obj.num);
          obj.num.material.map?.dispose();
          obj.num.material.dispose();
          obj.num = null;
        }
        if (spec.number) {
          obj.num = numberSprite(spec.number);
          obj.num.position.set(0.36 * t.size, 0.12 + 1.45 * t.size, 0);
          obj.group.add(obj.num);
        }
        obj.numText = spec.number;
      }
      if (obj.num) obj.num.visible = !!obj.model;
      const key = specKey(spec);
      if (key !== obj.key) {
        obj.key = key;
        const o = obj;
        if (!o.model) drawMedallion(o.canvas, spec, () => (o.texture.needsUpdate = true));
        (o.base.material as THREE.MeshStandardMaterial).color.set(spec.down ? '#3a3530' : t.color);
      }
      const baseMat = obj.base.material as THREE.MeshStandardMaterial;
      baseMat.transparent = t.hidden;
      baseMat.opacity = t.hidden ? 0.35 : 1;
      // Posición (salvo la que se está arrastrando)
      if (!(w.drag?.kind === 'token' && w.drag.id === t.id)) obj.target.set(t.x + t.size / 2, 0, t.y + t.size / 2);
      (obj.sprite.material as THREE.SpriteMaterial).opacity = t.hidden ? 0.45 : 1;
      // Barra de PG
      const ratio = t.maxHp > 0 ? Math.max(0, Math.min(1, t.hp / t.maxHp)) : t.maxHp < 0 ? Math.max(0, t.hp) / 4 : 1;
      obj.hp.scale.x = Math.max(0.001, ratio);
      obj.hp.position.x = (-(1 - ratio) * 0.7 * t.size) / 2;
      (obj.hp.material as THREE.MeshBasicMaterial).color.set(ratio > 0.5 ? '#4f8d64' : ratio > 0.25 ? '#c08a2c' : '#a8372b');
      obj.hp.visible = t.hp !== 0 && !isProp;
    }
    for (const [id, obj] of w.tokens) if (!seen.has(id)) disposeToken(w, obj, id);
  }, [props.tokens, props.icons, props.state.characters, brokenCount]);

  // ---------- Niebla ----------
  const rebuildFog = (pending?: { cells: Set<string>; reveal: boolean }) => {
    const w = world.current;
    if (!w) return;
    const p = propsRef.current;
    if (w.fogMesh) {
      w.scene.remove(w.fogMesh);
      w.fogMesh.geometry.dispose();
      (w.fogMesh.material as THREE.Material).dispose();
      w.fogMesh = null;
    }
    if (w.dimMesh) {
      w.scene.remove(w.dimMesh);
      disposeObject(w.dimMesh);
      w.dimMesh = null;
    }
    const m = p.state.map;
    if (!m.fogEnabled && !m.vision) return;
    const hidden: [number, number][] = [];
    const dim: [number, number][] = [];
    const dusk: [number, number][] = [];
    for (let y = 0; y < m.rows; y++)
      for (let x = 0; x < m.cols; x++) {
        const d = p.dark(`${x},${y}`, pending);
        if (d === 2) hidden.push([x, y]);
        else if (d === 1) dim.push([x, y]);
        else if (p.dim.has(`${x},${y}`)) dusk.push([x, y]);
      }
    // Lo ya explorado que ahora no se ve, más oscuro que la penumbra a la vista
    if (dim.length || dusk.length) {
      w.dimMesh = new THREE.Group();
      const mt = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
      for (const [cells, opacity] of [[dim, p.state.me.isGm ? 0.3 : 0.55], [dusk, 0.26]] as const) {
        if (!cells.length) continue;
        const dm = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#07060c', transparent: true, opacity, depthWrite: false }), cells.length);
        cells.forEach(([x, y], i) => dm.setMatrixAt(i, mt.clone().setPosition(x + 0.5, 0.04, y + 0.5)));
        dm.renderOrder = 8;
        w.dimMesh.add(dm);
      }
      w.scene.add(w.dimMesh);
    }
    if (!hidden.length) return;
    const gm = p.state.me.isGm;
    const mat = new THREE.MeshStandardMaterial({ color: '#0b0806', roughness: 1, transparent: gm, opacity: gm ? 0.55 : 1, depthWrite: !gm });
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.6, 1), mat, hidden.length);
    const mtx = new THREE.Matrix4();
    hidden.forEach(([x, y], i) => mesh.setMatrixAt(i, mtx.makeTranslation(x + 0.5, 0.3, y + 0.5)));
    mesh.castShadow = !gm;
    w.scene.add(mesh);
    w.fogMesh = mesh;
  };
  useEffect(() => rebuildFog(), [props.dark, props.dim, map.cols, map.rows, props.state.me.isGm]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- Paredes y puertas ----------
  useEffect(() => {
    const w = world.current!;
    for (const child of [...w.wallGroup.children]) {
      w.wallGroup.remove(child);
      disposeObject(child);
    }
    const isGm = props.state.me.isGm;
    for (const wall of map.walls ?? []) {
      const dx = wall.x2 - wall.x1;
      const dz = wall.y2 - wall.y1;
      const len = Math.hypot(dx, dz);
      if (!len) continue;
      const door = !!wall.door;
      const h = door ? 1.1 : 1.3;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(len, h, door ? 0.1 : 0.18),
        new THREE.MeshStandardMaterial({ color: door ? (wall.secret && isGm ? '#7a5c9c' : wall.locked && isGm ? '#8c3b2a' : '#7b5a36') : '#6d655c', roughness: 0.9, transparent: isGm && !!wall.secret, opacity: 0.8 }),
      );
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.wallId = wall.id;
      mesh.userData.door = door;
      // Abierta: la hoja gira 90° sobre la bisagra
      const ang = -Math.atan2(dz, dx) + (door && wall.open ? -Math.PI / 2 : 0);
      const ux = Math.cos(-ang);
      const uz = Math.sin(-ang);
      mesh.rotation.y = ang;
      mesh.position.set(wall.x1 + (ux * len) / 2, h / 2, wall.y1 + (uz * len) / 2);
      w.wallGroup.add(mesh);
    }
  }, [map.walls, props.state.me.isGm]);

  // ---------- Trampas ----------
  useEffect(() => {
    const w = world.current!;
    for (const child of [...w.trapGroup.children]) {
      w.trapGroup.remove(child);
      disposeObject(child);
    }
    for (const t of map.traps ?? []) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(t.size * 0.94, t.size * 0.94), new THREE.MeshBasicMaterial({ map: trapTexture(t.spent ? '#9a917f' : t.seen ? '#e0573f' : '#b48ae0'), transparent: true, opacity: t.spent ? 0.55 : 0.9, depthWrite: false }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(t.x + t.size / 2, 0.05, t.y + t.size / 2);
      mesh.userData.trapId = t.id;
      w.trapGroup.add(mesh);
    }
  }, [map.traps]);

  // ---------- Luz del lugar ----------
  useEffect(() => {
    const w = world.current!;
    const light = map.light ?? 'dia';
    w.sun.intensity = light === 'dia' ? 2.5 : light === 'penumbra' ? 1.5 : 1;
    w.sky.intensity = light === 'dia' ? 1.25 : light === 'penumbra' ? 0.95 : 0.75;
    const lit = light === 'dia' ? [] : props.tokens.filter((t) => lightOf(t));
    // Siempre el mismo número de luces: cambiarlo obliga a recompilar los materiales
    if (lit.length && !w.lamps.length)
      for (let i = 0; i < (window.innerWidth < 800 ? 4 : 8); i++) {
        const lamp = new THREE.PointLight('#ff9b45', 0, 10, 1.4);
        w.lamps.push(lamp);
        w.scene.add(lamp);
      }
    w.lamps.forEach((lamp, i) => {
      const t = lit[i];
      lamp.intensity = t ? 9 : 0;
      if (!t) return;
      lamp.distance = (lightOf(t) * 2) / map.feetPerCell + 1;
      lamp.position.set(t.x + t.size / 2, 1.5, t.y + t.size / 2);
    });
  }, [props.tokens, map.light, map.feetPerCell]);

  // ---------- Puntería: área y objetivos resaltados ----------
  useEffect(() => {
    showAreaRef.current();
    const w = world.current!;
    for (const [id, obj] of w.tokens) {
      const mat = obj.base.material as THREE.MeshStandardMaterial;
      mat.emissive.set(!aim || aim.area ? '#000000' : aim.picked.includes(id) ? '#c98a1e' : aim.ok.has(id) ? '#2f8f5c' : '#000000');
    }
    if (!aim?.area) w.hover = null;
  }, [aim, props.tokens]);

  // ---------- Conjuros ----------
  useEffect(() => fxRef.current?.sync(props.fx), [props.fx]);
  useEffect(() => zonesRef.current?.sync(props.state.effects), [props.state.effects]);

  // ---------- Pings ----------
  useEffect(() => {
    const w = world.current!;
    for (const p of props.pings) {
      if (w.pingObjs.has(p.id)) continue;
      const mesh = new THREE.Mesh(
        new THREE.RingGeometry(0.6, 0.75, 48),
        new THREE.MeshBasicMaterial({ color: p.color, transparent: true, depthTest: false, side: THREE.DoubleSide }),
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(p.x, 0.1, p.y);
      mesh.renderOrder = 11;
      w.scene.add(mesh);
      w.pingObjs.set(p.id, { mesh, born: performance.now() });
    }
  }, [props.pings]);

  // Órdenes del dial de cámara (girar, inclinar, acercar)
  useEffect(() => {
    const w = world.current;
    const cmd = props.camCommand;
    if (!w || !cmd) return;
    const offset = w.camera.position.clone().sub(w.controls.target);
    if (cmd.op === 'zoom') {
      const len = THREE.MathUtils.clamp(offset.length() / cmd.v, w.controls.minDistance, w.controls.maxDistance);
      offset.setLength(len);
    } else {
      const sph = new THREE.Spherical().setFromVector3(offset);
      if (cmd.op === 'orbit') sph.theta += cmd.v;
      else sph.phi = Math.max(0.15, Math.min(w.controls.maxPolarAngle, sph.phi + cmd.v));
      offset.setFromSpherical(sph);
    }
    w.camera.position.copy(w.controls.target).add(offset);
    w.controls.update();
  }, [props.camCommand]);

  return (
    <div className={`board3d tool-${props.tool}`} ref={hostRef}>
      <div className="labels3d" ref={labelRef} aria-hidden />
    </div>
  );
}
