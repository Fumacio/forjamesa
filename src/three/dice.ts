// Dados 3D con números en sus caras, skins y una física sencilla que siempre termina
// mostrando arriba el valor que tiró el servidor. Lo usan el tablero 3D (dados sobre la mesa)
// y la capa 2D (dados sobre el mapa).
import * as THREE from 'three';

import { skinById, type DiceSkin } from '../../shared/diceSkins.ts';
import type { DiceEvent } from '../../shared/types.ts';

export { DICE_SKINS, skinById, type DiceSkin } from '../../shared/diceSkins.ts';

// ---------- Geometrías ----------

/** d10 (trapezoedro pentagonal) con caras planas: anillos a ±0.1056 de una altura 1. */
function d10Positions(): number[] {
  const z = 0.10557;
  const T = new THREE.Vector3(0, 1, 0);
  const B = new THREE.Vector3(0, -1, 0);
  const U = (k: number) => {
    const a = (k * 72 * Math.PI) / 180;
    return new THREE.Vector3(Math.cos(a), z, Math.sin(a));
  };
  const L = (k: number) => {
    const a = ((k * 72 + 36) * Math.PI) / 180;
    return new THREE.Vector3(Math.cos(a), -z, Math.sin(a));
  };
  const out: number[] = [];
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => {
    for (const [p, q, r] of [
      [a, b, c],
      [a, c, d],
    ])
      out.push(p.x, p.y, p.z, q.x, q.y, q.z, r.x, r.y, r.z);
  };
  for (let k = 0; k < 5; k++) {
    quad(T, U(k), L(k), U(k + 1));
    quad(B, L(k), U(k + 1), L(k + 1));
  }
  return out;
}

function basePositions(sides: number): number[] {
  let g: THREE.BufferGeometry;
  if (sides === 4) g = new THREE.TetrahedronGeometry(1);
  else if (sides === 6) g = new THREE.BoxGeometry(1.15, 1.15, 1.15);
  else if (sides === 8) g = new THREE.OctahedronGeometry(1);
  else if (sides === 10) return d10Positions();
  else if (sides === 12) g = new THREE.DodecahedronGeometry(1);
  else g = new THREE.IcosahedronGeometry(1);
  const ni = g.index ? g.toNonIndexed() : g;
  return Array.from(ni.getAttribute('position').array as Float32Array);
}

interface Face {
  normal: THREE.Vector3;
  label: string;
}

interface DieTemplate {
  geometry: THREE.BufferGeometry;
  faces: Face[]; // en el orden de los números
  radius: number; // radio circunscrito (para choques)
  vertices: THREE.Vector3[]; // para calcular el apoyo en el suelo
}

/** Etiquetas de las caras según el tipo de dado. */
function labelsFor(kind: string, n: number): string[] {
  if (kind === 'd100') return Array.from({ length: 10 }, (_, i) => (i === 0 ? '00' : String(i * 10)));
  if (kind === 'd10') return Array.from({ length: 10 }, (_, i) => String(i));
  return Array.from({ length: n }, (_, i) => String(i + 1));
}

const templates = new Map<string, DieTemplate>();

/**
 * Agrupa los triángulos en caras planas, asigna un número a cada cara y genera
 * coordenadas UV que apuntan a su casilla en un atlas de números.
 */
function template(kind: string): DieTemplate {
  const cached = templates.get(kind);
  if (cached) return cached;
  const sides = kind === 'd100' ? 10 : Number(kind.slice(1));
  const pos = basePositions(sides);
  const tris: { v: THREE.Vector3[]; n: THREE.Vector3 }[] = [];
  for (let i = 0; i < pos.length; i += 9) {
    let v = [0, 3, 6].map((o) => new THREE.Vector3(pos[i + o], pos[i + o + 1], pos[i + o + 2]));
    let n = new THREE.Vector3().subVectors(v[1], v[0]).cross(new THREE.Vector3().subVectors(v[2], v[0])).normalize();
    const c = v[0].clone().add(v[1]).add(v[2]).divideScalar(3);
    if (n.dot(c) < 0) {
      v = [v[0], v[2], v[1]];
      n = n.negate();
    }
    tris.push({ v, n });
  }
  // Caras = triángulos con la misma normal
  const groups: { n: THREE.Vector3; tris: typeof tris }[] = [];
  for (const t of tris) {
    const g = groups.find((x) => x.n.dot(t.n) > 0.995);
    if (g) g.tris.push(t);
    else groups.push({ n: t.n.clone(), tris: [t] });
  }
  const labels = labelsFor(kind, groups.length);
  // Orden de numeración: caras opuestas suman n+1 cuando se puede (como un dado real)
  const order: number[] = [];
  const used = new Set<number>();
  for (let i = 0; i < groups.length; i++) {
    if (used.has(i)) continue;
    order.push(i);
    used.add(i);
    let opp = -1;
    let best = 0;
    groups.forEach((g, j) => {
      if (used.has(j)) return;
      const d = -g.n.dot(groups[i].n);
      if (d > best) {
        best = d;
        opp = j;
      }
    });
    if (opp >= 0 && best > 0.9) {
      order.push(opp);
      used.add(opp);
    }
  }
  // order = [a, opuesta(a), b, opuesta(b)...] -> etiquetas 1,n,2,n-1...
  const faceLabel = new Map<number, string>();
  const total = groups.length;
  order.forEach((gi, k) => {
    const pair = Math.floor(k / 2);
    const idx = k % 2 === 0 ? pair : total - 1 - pair;
    faceLabel.set(gi, labels[idx]);
  });

  const cols = Math.ceil(Math.sqrt(total));
  const cell = 1 / cols;
  const positions: number[] = [];
  const uvs: number[] = [];
  const faces: Face[] = new Array(total);
  groups.forEach((g, gi) => {
    const label = faceLabel.get(gi)!;
    const idx = labels.indexOf(label);
    faces[idx] = { normal: g.n.clone(), label };
    // Base 2D de la cara
    const verts = g.tris.flatMap((t) => t.v);
    const center = verts.reduce((a, v) => a.add(v), new THREE.Vector3()).divideScalar(verts.length);
    const up = Math.abs(g.n.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const u = new THREE.Vector3().crossVectors(up, g.n).normalize();
    const w = new THREE.Vector3().crossVectors(g.n, u).normalize();
    const r = Math.max(...verts.map((v) => v.clone().sub(center).length()));
    const cx = (idx % cols) * cell + cell / 2;
    const cy = 1 - (Math.floor(idx / cols) * cell + cell / 2);
    for (const t of g.tris)
      for (const v of t.v) {
        positions.push(v.x, v.y, v.z);
        const d = v.clone().sub(center);
        uvs.push(cx + (d.dot(u) / r) * cell * 0.5, cy + (d.dot(w) / r) * cell * 0.5);
      }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  const vertices: THREE.Vector3[] = [];
  for (let i = 0; i < positions.length; i += 3) vertices.push(new THREE.Vector3(positions[i], positions[i + 1], positions[i + 2]));
  const t: DieTemplate = { geometry, faces, radius: Math.max(...vertices.map((v) => v.length())), vertices };
  templates.set(kind, t);
  return t;
}

/** Atlas con los números de un tipo de dado en una skin. */
const atlases = new Map<string, THREE.CanvasTexture>();
function atlas(kind: string, skin: DiceSkin) {
  const key = `${kind}|${skin.id}`;
  let tex = atlases.get(key);
  if (tex) return tex;
  const t = template(kind);
  const total = t.faces.length;
  const cols = Math.ceil(Math.sqrt(total));
  const px = 128;
  const c = document.createElement('canvas');
  c.width = c.height = cols * px;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = skin.face;
  ctx.fillRect(0, 0, c.width, c.height);
  // Vetas suaves para que no parezca plástico liso
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.02 + Math.random() * 0.03})`;
    ctx.beginPath();
    ctx.arc(Math.random() * c.width, Math.random() * c.height, 10 + Math.random() * 40, 0, Math.PI * 2);
    ctx.fill();
  }
  const small = kind === 'd4' || kind === 'd8' || kind === 'd20';
  t.faces.forEach((f, i) => {
    const x = (i % cols) * px + px / 2;
    const y = Math.floor(i / cols) * px + px / 2;
    const size = f.label.length > 1 ? (small ? 34 : 40) : small ? 44 : 56;
    ctx.font = `bold ${size}px "IM Fell English", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Grabado: sombra clara debajo y tinta encima
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillText(f.label, x + 1.5, y + 3);
    ctx.fillStyle = skin.ink;
    ctx.fillText(f.label, x, y + 2);
    if (f.label === '6' || f.label === '9') ctx.fillRect(x - 12, y + size * 0.42, 24, 4);
  });
  tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  atlases.set(key, tex);
  return tex;
}

export function dieKind(sides: number, tens = false) {
  if (tens) return 'd100';
  return [4, 6, 8, 10, 12, 20].includes(sides) ? `d${sides}` : 'd20';
}

// ---------- Lanzamiento con física sencilla ----------

interface RolledDie {
  mesh: THREE.Mesh;
  t: DieTemplate;
  scale: number;
  vel: THREE.Vector3;
  spin: THREE.Vector3; // velocidad angular (rad/s)
  target: THREE.Quaternion; // orientación final con el valor arriba
  settled: boolean;
  dropped: boolean;
  label: string;
}

export interface ThrowOptions {
  center: THREE.Vector3; // dónde caen
  size: number; // tamaño del dado (unidades de la escena)
  spread: number; // radio de la zona de caída
  fromAzimuth: number; // desde qué dirección llegan (radianes)
  viewDir: THREE.Vector3; // hacia dónde mira la cámara (para orientar el d4)
  reduced: boolean; // movimiento reducido: aparecen ya quietos
  glow?: string | null; // brillo del d20 en críticos y pifias
}

export class DiceThrow {
  group = new THREE.Group();
  dice: RolledDie[] = [];
  born = performance.now();
  settledAt: number | null = null;
  private opts: ThrowOptions;
  private materials: THREE.Material[] = [];

  constructor(list: { sides: number; value: number; dropped: boolean }[], skin: DiceSkin, opts: ThrowOptions) {
    this.opts = opts;
    // El d100 se muestra como dos d10: decenas y unidades
    const expanded: { kind: string; label: string; dropped: boolean }[] = [];
    for (const d of list) {
      if (d.sides === 100) {
        const v = d.value % 100;
        expanded.push({ kind: 'd100', label: v < 10 ? '00' : String(Math.floor(v / 10) * 10), dropped: d.dropped });
        expanded.push({ kind: 'd10', label: String(v % 10), dropped: d.dropped });
      } else {
        const kind = dieKind(d.sides);
        const label = kind === 'd10' ? String(d.value % 10) : String(d.value);
        expanded.push({ kind, label, dropped: d.dropped });
      }
    }
    const n = expanded.length;
    expanded.forEach((d, i) => {
      const t = template(d.kind);
      const mat = new THREE.MeshStandardMaterial({
        map: atlas(d.kind, skin),
        roughness: skin.roughness,
        metalness: skin.metalness,
        transparent: !!skin.opacity && skin.opacity < 1,
        opacity: skin.opacity ?? 1,
        flatShading: true,
      });
      if (d.dropped) mat.color.set('#8a8580');
      else if (opts.glow && d.kind === 'd20') {
        mat.emissive = new THREE.Color(opts.glow);
        mat.emissiveIntensity = 0.28;
      }
      mat.userData.base = mat.opacity;
      this.materials.push(mat);
      const mesh = new THREE.Mesh(t.geometry, mat);
      mesh.castShadow = true;
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(t.geometry, 12), new THREE.LineBasicMaterial({ color: skin.edge, transparent: true }));
      (edges.material as THREE.Material).userData.base = 1;
      this.materials.push(edges.material as THREE.Material);
      mesh.add(edges);
      const k = d.kind === 'd6' ? 0.85 : 1;
      const scale = (opts.size / 2) * k;
      mesh.scale.setScalar(scale);

      // Orientación final: la cara con el valor hacia arriba (el d4, apoyado en una cara)
      const face = t.faces.find((f) => f.label === d.label) ?? t.faces[0];
      let up = new THREE.Vector3(0, 1, 0);
      if (d.kind === 'd4') {
        const toCam = opts.viewDir.clone().setY(0).normalize().negate();
        up = new THREE.Vector3(0, 1 / 3, 0).addScaledVector(toCam, Math.sqrt(8 / 9)).normalize();
      }
      const target = new THREE.Quaternion().setFromUnitVectors(face.normal, up);
      target.premultiply(new THREE.Quaternion().setFromAxisAngle(up, Math.random() * Math.PI * 2));

      // Posición de llegada: en fila desordenada alrededor del centro
      const ang = opts.fromAzimuth;
      const spreadAngle = ((i - (n - 1) / 2) / Math.max(1, n)) * 1.4;
      const dir = new THREE.Vector3(Math.cos(ang + Math.PI + spreadAngle * 0.3), 0, Math.sin(ang + Math.PI + spreadAngle * 0.3));
      const start = opts.center.clone().addScaledVector(new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang)), opts.spread * 2.2);
      start.x += (Math.random() - 0.5) * opts.spread * 0.8;
      start.z += (Math.random() - 0.5) * opts.spread * 0.8;
      start.y = opts.size * (2.2 + Math.random() * 1.2);
      const speed = opts.spread * (2.6 + Math.random() * 0.9);
      const die: RolledDie = {
        mesh,
        t,
        scale,
        vel: dir.multiplyScalar(speed).setY(opts.size * 2),
        spin: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(26),
        target,
        settled: false,
        dropped: d.dropped,
        label: d.label,
      };
      mesh.position.copy(start);
      mesh.quaternion.setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6));
      if (opts.reduced) {
        mesh.quaternion.copy(target);
        mesh.position.copy(opts.center).add(new THREE.Vector3((i - (n - 1) / 2) * opts.size * 1.3, 0, 0));
        mesh.position.y = this.restHeight(die);
        die.settled = true;
      }
      this.dice.push(die);
      this.group.add(mesh);
    });
    if (opts.reduced) this.settledAt = performance.now();
  }

  /** Altura del centro para que el dado toque el suelo con su orientación actual. */
  private restHeight(d: RolledDie) {
    let min = Infinity;
    const v = new THREE.Vector3();
    for (const p of d.t.vertices) {
      v.copy(p).applyQuaternion(d.mesh.quaternion);
      min = Math.min(min, v.y);
    }
    return -min * d.scale;
  }

  /** Avanza la simulación. Devuelve true mientras siga viva. */
  step(dt: number, now: number): boolean {
    const g = this.opts.size * 18; // gravedad proporcional al tamaño
    const floor = this.opts.center.y;
    let all = true;
    for (const d of this.dice) {
      if (d.settled) continue;
      all = false;
      const m = d.mesh;
      const age = (now - this.born) / 1000;
      d.vel.y -= g * dt;
      m.position.addScaledVector(d.vel, dt);
      // Giro libre
      const w = d.spin.length();
      if (w > 1e-3) m.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(d.spin.clone().divideScalar(w), w * dt)).normalize();
      // Suelo: rebote amortiguado y rozamiento
      const rest = floor + this.restHeight(d);
      if (m.position.y < rest) {
        m.position.y = rest;
        if (d.vel.y < 0) d.vel.y = -d.vel.y * 0.38;
        d.vel.x *= 0.72;
        d.vel.z *= 0.72;
        d.spin.multiplyScalar(0.62);
      }
      // Paredes suaves alrededor de la zona de caída
      const off = m.position.clone().sub(this.opts.center).setY(0);
      const maxR = this.opts.spread * 1.6;
      if (off.length() > maxR && off.dot(d.vel.clone().setY(0)) > 0 && age > 0.35) {
        const nrm = off.normalize();
        d.vel.addScaledVector(nrm, -1.6 * d.vel.clone().setY(0).dot(nrm));
      }
      // Al frenar, gira hacia la cara del resultado y se asienta
      const slow = d.vel.length() < this.opts.size * 1.8 && m.position.y - rest < this.opts.size * 0.3;
      if (slow || age > 1.1) {
        const k = 1 - Math.pow(0.0008, dt); // aproximación exponencial
        m.quaternion.slerp(d.target, Math.min(1, k * (age > 1.4 ? 2 : 1)));
        d.spin.multiplyScalar(0.85);
        if (m.quaternion.angleTo(d.target) < 0.01 && d.vel.length() < this.opts.size * 0.5) {
          m.quaternion.copy(d.target);
          m.position.y = floor + this.restHeight(d);
          d.settled = true;
        }
      }
    }
    // Choques simples entre dados (separación por esferas)
    for (let i = 0; i < this.dice.length; i++)
      for (let j = i + 1; j < this.dice.length; j++) {
        const a = this.dice[i].mesh.position;
        const b = this.dice[j].mesh.position;
        const min = this.opts.size * 0.95;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 1e-4 && dist < min) {
          const push = (min - dist) / 2;
          a.x -= (dx / dist) * push;
          a.z -= (dz / dist) * push;
          b.x += (dx / dist) * push;
          b.z += (dz / dist) * push;
        }
      }
    if (all && this.settledAt === null) this.settledAt = now;
    // Se desvanece al final
    const life = this.settledAt ? now - this.settledAt : 0;
    if (life > 2600) {
      const k = Math.max(0, 1 - (life - 2600) / 400);
      for (const mt of this.materials) {
        mt.transparent = true;
        mt.opacity = k * (mt.userData.base ?? 1);
      }
      if (k <= 0) return false;
    }
    return now - this.born < 9000;
  }

  get settled() {
    return this.settledAt !== null;
  }

  dispose() {
    this.group.removeFromParent();
    for (const mt of this.materials) mt.dispose();
    this.group.traverse((o) => {
      if (o instanceof THREE.LineSegments) o.geometry.dispose();
    });
  }
}


// ---------- Mesa de dados: lanza las tiradas públicas nuevas y avisa al asentarse ----------

export class DiceTable {
  private list: { t: DiceThrow; ev: DiceEvent; told: boolean }[] = [];
  private seen = new Set<string>();

  constructor(
    private parent: THREE.Object3D,
    private onSettled: (ev: DiceEvent) => void,
  ) {}

  sync(events: DiceEvent[], opts: () => ThrowOptions) {
    for (const ev of events) {
      if (this.seen.has(ev.id) || !ev.public || !ev.dice.length) continue;
      this.seen.add(ev.id);
      const glow = ev.crit === 'hit' ? '#ffb733' : ev.crit === 'miss' ? '#d8332a' : null;
      const t = new DiceThrow(ev.dice, skinById(ev.skin), { ...opts(), glow });
      this.parent.add(t.group);
      this.list.push({ t, ev, told: false });
    }
  }

  update(dt: number, now: number) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const it = this.list[i];
      // Pasos fijos: aunque el navegador vaya a pocos cuadros, la física avanza a tiempo real
      let left = Math.min(dt, 0.6);
      let alive = true;
      do {
        const h = Math.min(left, 1 / 60);
        alive = it.t.step(h, now - (left - h) * 1000);
        left -= h;
      } while (left > 1e-4 && alive);
      if (it.t.settled && !it.told) {
        it.told = true;
        this.onSettled(it.ev);
      }
      if (!alive) {
        if (!it.told) this.onSettled(it.ev);
        it.t.dispose();
        this.list.splice(i, 1);
      }
    }
  }

  get busy() {
    return this.list.length > 0;
  }

  dispose() {
    for (const it of this.list) it.t.dispose();
    this.list = [];
  }
}

export const prefersReducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
