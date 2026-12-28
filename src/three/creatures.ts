// Miniaturas de las criaturas que no son humanoides: bestias, elementales, cienos, constructos…
// Una figura por familia, teñida con el color de cada una. Miran hacia +Z y ocupan una casilla.
import * as THREE from 'three';
import { add, box, cone, cyl, mat, sph } from './prims.ts';

const HORN = '#efe6cf';
const DARK = '#1a1410';

const shade = (hex: string, amt: number) => `#${new THREE.Color(hex).lerp(new THREE.Color(amt > 0 ? '#ffffff' : '#000000'), Math.abs(amt)).getHexString()}`;
const sides = [-1, 1] as const;

function eyes(g: THREE.Object3D, y: number, z: number, gap: number, r = 0.018, color = DARK, glow?: string) {
  for (const s of sides) add(g, sph(r, 6), mat(color, glow ? { emissive: glow } : {}), [s * gap, y, z]);
}

interface Beast {
  body: string;
  belly?: string;
  length?: number;
  height?: number; // altura del lomo
  girth?: number;
  neck?: number; // largo del cuello
  snout?: number;
  ears?: 'point' | 'round' | 'big';
  horns?: 'one' | 'antlers' | 'curved' | 'nose';
  tusks?: boolean;
  trunk?: boolean;
  mane?: string;
  tail?: 'thin' | 'bushy' | 'short';
  wings?: string;
  beak?: string;
}

/** Cuadrúpedo con cuello, hocico, cuernos, crin… según la especie. */
function beast(o: Beast) {
  const g = new THREE.Group();
  const m = mat(o.body, { rough: 0.85 });
  const L = o.length ?? 0.8;
  const H = o.height ?? 0.5;
  const w = o.girth ?? 0.26;
  add(g, sph(0.5, 16), m, [0, H, 0]).scale.set(w, w * 1.05, L * 0.75);
  if (o.belly) add(g, sph(0.5, 12), mat(o.belly), [0, H - w * 0.12, 0]).scale.set(w * 0.86, w * 0.88, L * 0.62);
  for (const sx of sides)
    for (const sz of sides) {
      add(g, cyl(w * 0.17, w * 0.12, H, 8), m, [sx * w * 0.3, H / 2, sz * L * 0.26]);
      add(g, cyl(w * 0.15, w * 0.17, 0.04, 8), mat(DARK), [sx * w * 0.3, 0.02, sz * L * 0.26]);
    }
  const n = o.neck ?? 0.12;
  const hy = H + w * 0.3 + n * 0.8;
  const hz = L * 0.36 + n * 0.5;
  const neck = add(g, cyl(w * 0.24, w * 0.36, n + w * 0.6, 10), m, [0, (H + hy) / 2 + 0.01, (L * 0.28 + hz) / 2], [0.6, 0, 0]);
  if (o.mane) {
    if (o.neck) add(g, box(0.035, n + w * 0.7, 0.07), mat(o.mane), [0, neck.position.y + 0.05, neck.position.z - w * 0.28], [0.6, 0, 0]);
    else add(g, sph(w * 0.62, 14), mat(o.mane), [0, hy, hz - w * 0.12]).scale.set(1, 1, 0.6);
  }
  const head = new THREE.Group();
  head.position.set(0, hy, hz);
  g.add(head);
  const r = w * 0.42;
  add(head, sph(r, 14), m);
  eyes(head, r * 0.35, r * 0.75, r * 0.55, r * 0.15);
  if (o.beak) add(head, cone(r * 0.45, r * 1.3, 8), mat(o.beak), [0, -r * 0.1, r * 1.25], [Math.PI / 2 + 0.3, 0, 0]);
  else {
    const sn = (o.snout ?? 1) * r;
    add(head, cyl(r * 0.45, r * 0.65, sn * 1.3, 10), m, [0, -r * 0.2, r * 0.6 + sn * 0.5], [Math.PI / 2 + 0.15, 0, 0]);
    add(head, sph(r * 0.18, 6), mat(DARK), [0, -r * 0.12 - sn * 0.12, r * 0.65 + sn * 1.12]);
  }
  for (const s of sides) {
    if (o.ears === 'point') add(head, cone(r * 0.25, r * 0.8, 6), m, [s * r * 0.55, r * 0.95, -r * 0.1], [0, 0, -s * 0.25]);
    if (o.ears === 'round') add(head, sph(r * 0.3, 8), m, [s * r * 0.75, r * 0.7, -r * 0.1]);
    if (o.ears === 'big') add(head, sph(r * 0.95, 12), m, [s * r * 1.35, r * 0.1, -r * 0.3]).scale.set(0.9, 1.1, 0.15);
    const horn = mat(HORN, { rough: 0.5 });
    if (o.horns === 'curved') add(head, cone(r * 0.2, r * 1.3, 8), horn, [s * r * 0.55, r * 1.1, -r * 0.45], [-0.8, 0, -s * 0.3]);
    if (o.horns === 'antlers') {
      add(head, cyl(r * 0.07, r * 0.1, r * 2, 6), horn, [s * r * 0.8, r * 1.6, -r * 0.2], [-0.2, 0, -s * 0.5]);
      add(head, cyl(r * 0.05, r * 0.07, r * 0.9, 6), horn, [s * r * 0.95, r * 1.9, r * 0.2], [0.7, 0, -s * 0.2]);
      add(head, cyl(r * 0.05, r * 0.07, r * 0.8, 6), horn, [s * r * 1.45, r * 2.1, -r * 0.3], [0, 0, -s * 1.1]);
    }
    if (o.tusks) add(head, cone(r * 0.14, r * (o.trunk ? 1.8 : 0.7), 6), horn, [s * r * 0.45, -r * 0.4, r * 1.3], o.trunk ? [1.2, 0, 0] : [-0.2, 0, -s * 0.2]);
  }
  if (o.horns === 'one') add(head, cone(r * 0.14, r * 2, 8), mat(HORN, { rough: 0.3 }), [0, r * 1.4, r * 0.7], [0.6, 0, 0]);
  if (o.horns === 'nose') add(head, cone(r * 0.3, r * 1.2, 8), mat(HORN), [0, r * 0.4, r * 1.4], [0.3, 0, 0]);
  if (o.trunk) for (let i = 0; i < 4; i++) add(head, cyl(r * (0.3 - i * 0.04), r * (0.34 - i * 0.04), r * 0.8, 8), m, [0, -r * (0.35 + i * 0.6), r * (1.25 + i * 0.12)], [-0.2, 0, 0]);
  if (o.tail === 'thin') add(g, cyl(0.012, 0.02, L * 0.45, 6), m, [0, H + 0.02, -L * 0.5], [-0.9, 0, 0]);
  if (o.tail === 'bushy') add(g, sph(0.5, 10), mat(o.mane ?? o.body), [0, H - 0.02, -L * 0.5], [-0.8, 0, 0]).scale.set(0.09, 0.09, L * 0.42);
  if (o.tail === 'short') add(g, sph(0.035, 8), m, [0, H + 0.05, -L * 0.4]);
  if (o.wings) featherWings(g, o.wings, H + w * 0.45, 0, 0.42);
  return g;
}

/** Par de alas de tres plumas largas. */
export function featherWings(g: THREE.Object3D, color: string, y: number, z: number, span: number) {
  const m = mat(color, { rough: 0.9 });
  for (const s of sides)
    for (let i = 0; i < 3; i++) add(g, sph(0.5, 10), m, [s * span * (0.55 - i * 0.06), y + span * 0.28 - i * span * 0.16, z - 0.03 - i * 0.05], [0, s * 0.25, s * (0.55 - i * 0.28)]).scale.set(span * 1.1, span * 0.3, 0.03);
}

function bird(c: string) {
  const g = new THREE.Group();
  const m = mat(c);
  add(g, sph(0.5, 14), m, [0, 0.36, 0], [-0.5, 0, 0]).scale.set(0.24, 0.26, 0.46);
  add(g, sph(0.1, 12), mat(shade(c, 0.35)), [0, 0.58, 0.16]);
  add(g, cone(0.035, 0.12, 8), mat('#e3b23a'), [0, 0.56, 0.28], [Math.PI / 2 + 0.3, 0, 0]);
  eyes(g, 0.61, 0.23, 0.055, 0.016);
  add(g, box(0.16, 0.02, 0.24), m, [0, 0.24, -0.26], [0.4, 0, 0]);
  for (const s of sides) add(g, cyl(0.014, 0.014, 0.22, 6), mat('#e3b23a'), [s * 0.06, 0.11, 0]);
  featherWings(g, shade(c, -0.15), 0.44, 0, 0.46);
  return g;
}

function snake(c: string, y = 0.07) {
  const g = new THREE.Group();
  const m = mat(c, { rough: 0.5 });
  // Tres vueltas en el suelo y el cuello levantado
  add(g, new THREE.TorusGeometry(0.3, 0.075, 10, 32), m, [0, y, -0.05], [Math.PI / 2, 0, 0]);
  add(g, new THREE.TorusGeometry(0.2, 0.07, 10, 28), m, [0, y + 0.1, -0.05], [Math.PI / 2, 0, 0]);
  const curve = new THREE.CatmullRomCurve3([[0.12, 0.2, -0.05], [0.04, 0.36, -0.12], [0, 0.52, 0], [0, 0.62, 0.14]].map((p) => new THREE.Vector3(...(p as [number, number, number]))));
  add(g, new THREE.TubeGeometry(curve, 20, 0.065, 10), m);
  add(g, sph(0.5, 12), m, [0, 0.64, 0.2]).scale.set(0.19, 0.12, 0.26);
  eyes(g, 0.68, 0.27, 0.06, 0.016, '#ffcf4a', '#ff9a1a');
  add(g, box(0.012, 0.006, 0.1), mat('#c0303a'), [0, 0.62, 0.36]);
  return g;
}

function hydra(c: string) {
  const g = new THREE.Group();
  const m = mat(c, { rough: 0.6 });
  add(g, sph(0.5, 16), m, [0, 0.24, -0.08]).scale.set(0.5, 0.4, 0.66);
  for (const sx of sides) for (const sz of sides) add(g, cyl(0.06, 0.07, 0.2, 8), m, [sx * 0.2, 0.1, sz * 0.18 - 0.08]);
  add(g, cone(0.09, 0.4, 8), m, [0, 0.2, -0.45], [-Math.PI / 2 - 0.1, 0, 0]);
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 0.42;
    const x = Math.sin(a) * 0.36;
    const top = 0.78 - Math.abs(i - 2) * 0.08;
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(x * 0.3, 0.32, 0.12), new THREE.Vector3(x * 0.8, top - 0.2, 0.08), new THREE.Vector3(x, top, 0.24)]);
    add(g, new THREE.TubeGeometry(curve, 12, 0.045, 8), m);
    add(g, sph(0.5, 10), m, [x, top, 0.3]).scale.set(0.13, 0.1, 0.2);
    for (const s of sides) add(g, sph(0.013, 6), mat('#ffcf4a', { emissive: '#ff9a1a' }), [x + s * 0.04, top + 0.035, 0.35]);
  }
  return g;
}

function fish(c: string) {
  const g = new THREE.Group();
  const m = mat(c, { rough: 0.4 });
  add(g, cyl(0.02, 0.05, 0.24, 8), mat('#7fb6d8', { opacity: 0.5 }), [0, 0.12, 0]);
  add(g, sph(0.5, 16), m, [0, 0.4, 0]).scale.set(0.24, 0.28, 0.86);
  add(g, sph(0.5, 12), mat(shade(c, 0.55)), [0, 0.36, 0.03]).scale.set(0.2, 0.22, 0.74);
  add(g, cone(0.1, 0.22, 4), m, [0, 0.6, -0.04], [-0.4, 0.78, 0]).scale.set(0.25, 1, 1);
  add(g, box(0.02, 0.32, 0.12), m, [0, 0.42, -0.46], [0.3, 0, 0]);
  for (const s of sides) add(g, box(0.24, 0.02, 0.12), m, [s * 0.18, 0.32, 0.08], [0, s * 0.4, -s * 0.4]);
  eyes(g, 0.44, 0.33, 0.075, 0.018);
  return g;
}

function octopus(c: string) {
  const g = new THREE.Group();
  const m = mat(c, { rough: 0.4 });
  add(g, sph(0.24, 18), m, [0, 0.46, -0.04]).scale.set(1, 1.25, 1);
  eyes(g, 0.4, 0.17, 0.1, 0.035, '#f0e08a', '#6a5a1a');
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const at = (r: number, y: number) => new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
    add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([at(0.1, 0.3), at(0.26, 0.2), at(0.36, 0.05), at(0.46, 0.14)]), 14, 0.035, 7), m);
  }
  return g;
}

function bug(c: string) {
  const g = new THREE.Group();
  const m = mat(c, { rough: 0.35 });
  add(g, sph(0.5, 14), m, [0, 0.26, -0.1]).scale.set(0.4, 0.3, 0.56);
  add(g, sph(0.13, 12), mat(shade(c, -0.3)), [0, 0.25, 0.24]);
  add(g, box(0.012, 0.02, 0.5), mat(DARK), [0, 0.41, -0.1]);
  for (const s of sides) {
    for (let i = 0; i < 3; i++) add(g, cyl(0.016, 0.012, 0.34, 6), mat(DARK), [s * 0.27, 0.15, 0.12 - i * 0.17], [0, 0, s * 0.7]);
    add(g, cone(0.025, 0.16, 6), mat(DARK), [s * 0.06, 0.22, 0.4], [Math.PI / 2, 0, s * 0.35]);
    add(g, cyl(0.007, 0.007, 0.22, 4), mat(DARK), [s * 0.08, 0.4, 0.34], [0.8, 0, -s * 0.4]);
  }
  return g;
}

/** Escorpión y cangrejo: caparazón, patas y pinzas. */
function clawed(c: string, sting: boolean) {
  const g = new THREE.Group();
  const m = mat(c, { rough: 0.4 });
  add(g, sph(0.5, 14), m, [0, 0.2, 0]).scale.set(sting ? 0.3 : 0.52, 0.2, sting ? 0.5 : 0.36);
  for (const s of sides) {
    for (let i = 0; i < 4; i++) add(g, cyl(0.016, 0.01, 0.32, 6), m, [s * 0.3, 0.12, 0.12 - i * 0.1], [0, 0, s * 0.9]);
    add(g, cyl(0.03, 0.025, 0.26, 8), m, [s * 0.24, 0.22, 0.26], [1.1, 0, -s * 0.5]);
    add(g, sph(0.5, 10), m, [s * 0.32, 0.26, 0.42]).scale.set(0.13, 0.09, 0.2);
    add(g, cone(0.03, 0.13, 6), m, [s * 0.28, 0.27, 0.54], [Math.PI / 2, 0, 0]);
  }
  eyes(g, 0.3, sting ? 0.2 : 0.16, 0.05, 0.02);
  if (sting) {
    const tail = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.2, -0.22), new THREE.Vector3(0, 0.34, -0.42), new THREE.Vector3(0, 0.58, -0.36), new THREE.Vector3(0, 0.66, -0.14)]);
    add(g, new THREE.TubeGeometry(tail, 18, 0.045, 8), m);
    add(g, sph(0.065, 10), m, [0, 0.66, -0.12]);
    add(g, cone(0.03, 0.15, 8), mat(DARK), [0, 0.6, 0], [2.3, 0, 0]);
  }
  return g;
}

/** Reptil bajo de cuatro patas (lagarto, cocodrilo, basilisco) y, de pie, el dinosaurio. */
function reptile(c: string) {
  const g = new THREE.Group();
  const m = mat(c, { rough: 0.7 });
  add(g, sph(0.5, 14), m, [0, 0.17, 0]).scale.set(0.3, 0.2, 0.62);
  add(g, box(0.17, 0.07, 0.3), m, [0, 0.19, 0.4]);
  add(g, box(0.15, 0.03, 0.28), mat(shade(c, 0.4)), [0, 0.13, 0.4]);
  add(g, cone(0.09, 0.42, 8), m, [0, 0.15, -0.42], [-Math.PI / 2, 0, 0]);
  for (let i = 0; i < 6; i++) add(g, cone(0.025, 0.07, 4), mat(shade(c, -0.35)), [0, 0.29 - Math.abs(i - 2) * 0.018, 0.2 - i * 0.1]);
  for (const sx of sides) for (const sz of sides) add(g, cyl(0.035, 0.03, 0.2, 7), m, [sx * 0.18, 0.09, sz * 0.18], [0, 0, sx * 0.5]);
  eyes(g, 0.24, 0.32, 0.06, 0.018, '#ffcf4a');
  return g;
}

function dinosaur(c: string) {
  const g = new THREE.Group();
  const m = mat(c, { rough: 0.75 });
  add(g, sph(0.5, 14), m, [0, 0.5, -0.05], [-0.25, 0, 0]).scale.set(0.34, 0.36, 0.6);
  add(g, cone(0.13, 0.5, 10), m, [0, 0.46, -0.45], [-Math.PI / 2 + 0.05, 0, 0]);
  add(g, cyl(0.1, 0.15, 0.28, 10), m, [0, 0.68, 0.2], [0.6, 0, 0]);
  add(g, box(0.2, 0.13, 0.32), m, [0, 0.84, 0.36]);
  add(g, box(0.17, 0.05, 0.27), m, [0, 0.72, 0.35], [0.25, 0, 0]);
  for (let i = 0; i < 5; i++) for (const s of sides) add(g, cone(0.012, 0.045, 4), mat(HORN), [s * 0.085, 0.77, 0.26 + i * 0.06], [Math.PI, 0, 0]);
  eyes(g, 0.89, 0.4, 0.1, 0.02, '#ffcf4a', '#a05a00');
  for (const s of sides) {
    add(g, cyl(0.1, 0.06, 0.34, 8), m, [s * 0.15, 0.32, -0.04], [0.25, 0, 0]);
    add(g, cyl(0.05, 0.05, 0.22, 8), m, [s * 0.15, 0.11, 0], [-0.2, 0, 0]);
    add(g, box(0.1, 0.04, 0.18), m, [s * 0.15, 0.02, 0.05]);
    add(g, cyl(0.02, 0.018, 0.14, 6), m, [s * 0.13, 0.52, 0.26], [0.8, 0, 0]);
  }
  return g;
}

function frog(c: string) {
  const g = new THREE.Group();
  const m = mat(c, { rough: 0.4 });
  add(g, sph(0.5, 14), m, [0, 0.24, 0], [-0.3, 0, 0]).scale.set(0.5, 0.38, 0.56);
  add(g, sph(0.5, 12), mat(shade(c, 0.5)), [0, 0.19, 0.06]).scale.set(0.42, 0.28, 0.48);
  for (const s of sides) {
    add(g, sph(0.065, 10), m, [s * 0.13, 0.43, 0.14]);
    add(g, sph(0.035, 8), mat('#ffcf4a'), [s * 0.14, 0.45, 0.18]);
    add(g, sph(0.5, 10), m, [s * 0.25, 0.14, -0.12]).scale.set(0.16, 0.24, 0.32);
    add(g, box(0.1, 0.02, 0.2), m, [s * 0.28, 0.015, 0.02]);
    add(g, cyl(0.03, 0.025, 0.2, 7), m, [s * 0.18, 0.1, 0.22]);
  }
  return g;
}

function turtle(c: string) {
  const g = new THREE.Group();
  const skin = mat(shade(c, 0.25));
  add(g, new THREE.SphereGeometry(0.36, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(shade(c, -0.2), { rough: 0.6 }), [0, 0.18, -0.04]).scale.set(1, 0.85, 1.15);
  add(g, cyl(0.37, 0.35, 0.05, 20), mat(c), [0, 0.18, -0.04]).scale.set(1, 1, 1.12);
  add(g, sph(0.12, 12), skin, [0, 0.28, 0.46]);
  eyes(g, 0.33, 0.55, 0.06, 0.018, '#ffcf4a');
  for (const sx of sides) for (const sz of sides) add(g, sph(0.5, 8), skin, [sx * 0.3, 0.09, sz * 0.26 - 0.02]).scale.set(0.18, 0.16, 0.22);
  add(g, cone(0.05, 0.2, 6), skin, [0, 0.12, -0.5], [-Math.PI / 2, 0, 0]);
  return g;
}

function worm(c: string) {
  const g = new THREE.Group();
  const m = mat(c, { rough: 0.5 });
  const pts = [[0.2, 0.05, -0.36], [0.02, 0.3, -0.26], [0, 0.62, -0.08], [0, 0.72, 0.14], [0, 0.6, 0.3]].map((p) => new THREE.Vector3(...(p as [number, number, number])));
  const curve = new THREE.CatmullRomCurve3(pts);
  add(g, new THREE.TubeGeometry(curve, 26, 0.13, 14), m);
  for (let i = 1; i < 9; i++) {
    const p = curve.getPoint(i / 9);
    const ring = add(g, new THREE.TorusGeometry(0.132, 0.014, 6, 18), mat(shade(c, -0.3)), [p.x, p.y, p.z]);
    ring.lookAt(p.clone().add(curve.getTangent(i / 9)));
  }
  add(g, sph(0.13, 12), mat('#3a1018'), [0, 0.6, 0.3]);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    add(g, cone(0.022, 0.1, 5), mat(HORN), [Math.cos(a) * 0.1, 0.55 + Math.sin(a) * 0.1, 0.4], [Math.PI / 2 + 0.4, 0, 0]);
  }
  return g;
}

function bat(c: string) {
  const g = new THREE.Group();
  const m = mat(c);
  add(g, sph(0.5, 12), m, [0, 0.55, 0]).scale.set(0.2, 0.28, 0.2);
  add(g, sph(0.09, 12), m, [0, 0.74, 0.05]);
  eyes(g, 0.76, 0.12, 0.035, 0.014, '#ff5a4a', '#ff2a1a');
  for (const s of sides) {
    add(g, cone(0.035, 0.12, 6), m, [s * 0.06, 0.85, 0.02], [0, 0, -s * 0.3]);
    const wing = new THREE.Shape();
    wing.moveTo(0, 0.12);
    wing.lineTo(0.42, 0.24);
    wing.lineTo(0.44, -0.08);
    wing.lineTo(0.3, 0.02);
    wing.lineTo(0.2, -0.14);
    wing.lineTo(0.1, 0);
    wing.lineTo(0, -0.12);
    const geo = new THREE.ExtrudeGeometry(wing, { depth: 0.012, bevelEnabled: false });
    if (s < 0) geo.rotateY(Math.PI);
    add(g, geo, mat(shade(c, -0.2)), [s * 0.06, 0.56, 0], [0, -s * 0.25, 0]);
  }
  add(g, cyl(0.008, 0.008, 0.42, 5), mat('#7fb6d8', { opacity: 0.4 }), [0, 0.2, 0]);
  return g;
}

function ape(c: string) {
  const g = new THREE.Group();
  const m = mat(c, { rough: 0.95 });
  const skin = mat('#8a6a58');
  add(g, sph(0.5, 14), m, [0, 0.44, -0.04], [0.35, 0, 0]).scale.set(0.48, 0.52, 0.4);
  add(g, sph(0.13, 12), m, [0, 0.76, 0.12]);
  add(g, sph(0.09, 10), skin, [0, 0.73, 0.2]);
  eyes(g, 0.79, 0.25, 0.04, 0.014);
  for (const s of sides) {
    add(g, cyl(0.075, 0.06, 0.56, 9), m, [s * 0.29, 0.34, 0.12], [-0.2, 0, s * 0.12]);
    add(g, sph(0.075, 8), skin, [s * 0.32, 0.07, 0.18]);
    add(g, cyl(0.08, 0.07, 0.26, 8), m, [s * 0.14, 0.13, -0.12]);
  }
  return g;
}

/** Llama, remolino, ola o montón de rocas. */
function elemental(kind: string, c: string) {
  const g = new THREE.Group();
  if (kind === 'fuego') {
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const r = i ? 0.19 : 0;
      const h = i ? 0.42 + (i % 3) * 0.12 : 0.95;
      add(g, cone(i ? 0.12 : 0.22, h, 8), mat(i % 2 ? c : '#ffd05a', { emissive: i % 2 ? '#ff4a10' : '#ff9a20', opacity: 0.9 }), [Math.cos(a) * r, h / 2, Math.sin(a) * r], [Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12]);
    }
    eyes(g, 0.5, 0.17, 0.06, 0.028, '#fff6d0', '#fff0b0');
  } else if (kind === 'aire') {
    for (let i = 0; i < 7; i++) add(g, new THREE.TorusGeometry(0.1 + i * 0.045, 0.035, 8, 26), mat(c, { opacity: 0.55 }), [Math.sin(i * 1.3) * 0.04, 0.08 + i * 0.13, Math.cos(i * 1.3) * 0.04], [Math.PI / 2 + Math.sin(i) * 0.15, 0, 0]);
    eyes(g, 0.72, 0.3, 0.08, 0.03, '#ffffff', '#bfe6ff');
  } else if (kind === 'agua') {
    const m = mat(c, { opacity: 0.75, rough: 0.15 });
    add(g, cone(0.36, 0.75, 18), m, [0, 0.37, 0]);
    add(g, sph(0.2, 16), m, [0, 0.76, 0.05]);
    add(g, new THREE.TorusGeometry(0.34, 0.07, 10, 28), m, [0, 0.07, 0], [Math.PI / 2, 0, 0]);
    for (const s of sides) add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.12, 0.6, 0), new THREE.Vector3(s * 0.36, 0.62, 0.08), new THREE.Vector3(s * 0.4, 0.36, 0.22)]), 14, 0.06, 8), m);
    eyes(g, 0.8, 0.22, 0.07, 0.025, '#eaffff', '#9fe8ff');
  } else rocks(g, c);
  return g;
}

function rocks(g: THREE.Object3D, c: string, smooth = false) {
  const stone = (r: number, pos: [number, number, number], sc: [number, number, number], t = 0) => add(g, smooth ? box(r * 1.6, r * 1.6, r * 1.6) : new THREE.DodecahedronGeometry(r), mat(shade(c, t), { rough: 0.95, metal: smooth ? 0.25 : 0 }), pos, smooth ? [0, 0, 0] : [r * 7, r * 11, 0]).scale.set(...sc);
  stone(0.24, [0, 0.58, 0], [1.25, 1.05, 0.85]);
  stone(0.13, [0, 0.86, 0.05], [1, 1, 1], 0.1);
  for (const s of sides) {
    stone(0.12, [s * 0.32, 0.68, 0], [1, 1, 1], 0.05);
    stone(0.11, [s * 0.38, 0.46, 0.06], [0.85, 1.4, 0.85], -0.08);
    stone(0.12, [s * 0.39, 0.25, 0.12], [1, 1, 1], 0.04);
    stone(0.13, [s * 0.15, 0.17, 0], [0.9, 1.45, 0.95], -0.06);
  }
  eyes(g, 0.89, 0.16, 0.05, 0.022, '#ffd98a', '#ffb02a');
}

function ooze(c: string) {
  const g = new THREE.Group();
  const m = mat(c, { opacity: 0.82, rough: 0.12 });
  add(g, new THREE.SphereGeometry(0.42, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), m, [0, 0, 0]).scale.set(1, 0.85, 1);
  for (let i = 0; i < 6; i++) add(g, sph(0.09 + (i % 3) * 0.03, 10), m, [Math.cos(i * 1.05) * 0.36, 0.06, Math.sin(i * 1.05) * 0.36]).scale.set(1.2, 0.7, 1.2);
  for (let i = 0; i < 5; i++) add(g, sph(0.035, 8), mat(shade(c, 0.45)), [Math.cos(i * 2.2) * 0.2, 0.26 + (i % 2) * 0.05, Math.sin(i * 2.2) * 0.2]);
  add(g, sph(0.05, 8), mat(HORN), [0.1, 0.22, 0.24]);
  return g;
}

function tree(c: string) {
  const g = new THREE.Group();
  const bark = mat('#5a4230', { rough: 0.95 });
  add(g, cyl(0.12, 0.2, 0.6, 9), bark, [0, 0.36, 0]);
  for (const s of sides) {
    add(g, cyl(0.08, 0.11, 0.24, 7), bark, [s * 0.12, 0.1, 0.02], [0, 0, s * 0.25]);
    add(g, cyl(0.035, 0.06, 0.42, 7), bark, [s * 0.26, 0.52, 0.08], [0.5, 0, -s * 1.1]);
    for (let i = 0; i < 3; i++) add(g, cyl(0.01, 0.018, 0.16, 5), bark, [s * (0.42 + i * 0.02), 0.6 + (i - 1) * 0.05, 0.2], [1, 0, -s * (0.6 + i * 0.4)]);
  }
  const leaf = mat(c, { rough: 0.95 });
  for (const [x, y, z, r] of [[0, 0.86, 0, 0.24], [0.2, 0.76, 0.04, 0.16], [-0.2, 0.78, -0.02, 0.17], [0.02, 0.76, -0.18, 0.17]]) add(g, new THREE.IcosahedronGeometry(r, 1), leaf, [x, y, z]);
  eyes(g, 0.52, 0.13, 0.05, 0.022, '#ffe27a', '#d9a020');
  return g;
}

function mushroom(c: string) {
  const g = new THREE.Group();
  const one = (x: number, z: number, k: number) => {
    add(g, cyl(0.07 * k, 0.1 * k, 0.5 * k, 12), mat('#e0d6c0'), [x, 0.25 * k, z]);
    add(g, new THREE.SphereGeometry(0.28 * k, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(c), [x, 0.46 * k, z]).scale.set(1, 0.8, 1);
    for (let i = 0; i < 5; i++) add(g, sph(0.035 * k, 8), mat('#f0e6d0'), [x + Math.cos(i * 1.26) * 0.19 * k, 0.61 * k, z + Math.sin(i * 1.26) * 0.19 * k]);
  };
  one(0, 0, 1.3);
  one(0.28, 0.2, 0.6);
  one(-0.27, 0.14, 0.7);
  return g;
}

function ghost(c: string) {
  const g = new THREE.Group();
  const m = mat(c, { opacity: 0.55, emissive: shade(c, -0.7), rough: 0.4 });
  add(g, cone(0.3, 0.75, 18), m, [0, 0.5, 0]).castShadow = false;
  add(g, sph(0.17, 16), m, [0, 0.86, 0]).castShadow = false;
  for (let i = 0; i < 6; i++) add(g, cone(0.07, 0.2, 8), m, [Math.cos(i * 1.05) * 0.21, 0.08, Math.sin(i * 1.05) * 0.21], [Math.PI, 0, 0]).castShadow = false;
  for (const s of sides) add(g, cyl(0.035, 0.07, 0.36, 8), m, [s * 0.2, 0.66, 0.14], [1.1, 0, -s * 0.4]).castShadow = false;
  eyes(g, 0.89, 0.14, 0.06, 0.03, '#0c1a26');
  return g;
}

/** Manto, raya o alfombra que vuela a ras de suelo. */
function cloak(c: string) {
  const g = new THREE.Group();
  const geo = new THREE.PlaneGeometry(0.86, 0.86, 14, 14);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 7) * 0.05 + Math.cos(p.getY(i) * 6) * 0.04 - Math.abs(p.getX(i)) * 0.16);
  geo.computeVertexNormals();
  const m = mat(c, { rough: 0.95 }).clone();
  m.userData = {};
  m.side = THREE.DoubleSide;
  add(g, geo, m, [0, 0.42, 0], [-Math.PI / 2 + 0.15, 0, 0]);
  eyes(g, 0.44, 0.4, 0.09, 0.028, '#ff6a4a', '#ff2a10');
  add(g, cyl(0.02, 0.02, 0.34, 6), mat('#9aa3ad', { opacity: 0.3 }), [0, 0.17, 0]);
  return g;
}

function flyingSword() {
  const g = new THREE.Group();
  const steel = mat('#c9d0d6', { metal: 0.8, rough: 0.25 });
  const b = new THREE.Group();
  b.position.set(0, 0.55, 0);
  b.rotation.set(0.5, 0, 0.35);
  g.add(b);
  add(b, box(0.09, 0.62, 0.02), steel, [0, 0.14, 0]);
  add(b, cone(0.064, 0.13, 4), steel, [0, 0.51, 0], [0, Math.PI / 4, 0]).scale.set(1, 1, 0.3);
  add(b, box(0.3, 0.045, 0.06), mat('#d9ae52', { metal: 0.7 }), [0, -0.19, 0]);
  add(b, cyl(0.022, 0.022, 0.2, 8), mat('#5a3a22'), [0, -0.31, 0]);
  add(b, sph(0.04, 10), mat('#7fd3ff', { emissive: '#3a9adf' }), [0, -0.43, 0]);
  return g;
}

function swarm(c: string) {
  const g = new THREE.Group();
  const m = mat(c, { rough: 0.6 });
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4;
    const r = 0.08 + (i % 9) * 0.042;
    const y = 0.06 + ((i * 7) % 13) * 0.045;
    add(g, sph(0.5, 7), m, [Math.cos(a) * r, y, Math.sin(a) * r], [0, a, 0]).scale.set(0.07, 0.055, 0.12);
    if (i % 3 === 0) add(g, box(0.13, 0.008, 0.05), mat('#cfd6dc', { opacity: 0.55 }), [Math.cos(a) * r, y + 0.03, Math.sin(a) * r], [0, a, 0]);
  }
  return g;
}

function centaur(c: string) {
  const g = beast({ body: c, length: 0.78, height: 0.42, girth: 0.28, tail: 'bushy', mane: '#2e2018', neck: 0.01 });
  // El torso humano tapa la cabeza de la bestia
  const skin = mat('#c99872');
  add(g, cyl(0.13, 0.11, 0.36, 12), skin, [0, 0.66, 0.29]);
  add(g, sph(0.095, 12), skin, [0, 0.94, 0.3]);
  add(g, sph(0.1, 12), mat('#2e2018'), [0, 0.96, 0.27]);
  eyes(g, 0.95, 0.39, 0.035, 0.012);
  for (const s of sides) add(g, cyl(0.035, 0.03, 0.32, 8), skin, [s * 0.18, 0.66, 0.36], [0.5, 0, s * 0.2]);
  add(g, cyl(0.012, 0.012, 0.95, 6), mat('#7a5233'), [0.2, 0.62, 0.42], [0.15, 0, 0]);
  add(g, cone(0.03, 0.12, 6), mat('#c9d0d6', { metal: 0.8 }), [0.2, 1.14, 0.5], [0.15, 0, 0]);
  return g;
}

/** Figura de una familia de criaturas, o null si esa familia se construye en otro lado. */
export function buildCreature(key: string, c: string): THREE.Group | null {
  switch (key) {
    case 'perro':
      return beast({ body: c, belly: shade(c, 0.3), length: 0.72, height: 0.38, girth: 0.22, ears: 'point', snout: 1.1, tail: 'bushy' });
    case 'felino':
      return beast({ body: c, belly: shade(c, 0.4), length: 0.86, height: 0.4, girth: 0.27, ears: 'round', snout: 0.5, tail: 'thin', mane: shade(c, -0.45) });
    case 'caballo':
      return beast({ body: c, length: 0.8, height: 0.52, girth: 0.28, neck: 0.24, snout: 1.4, ears: 'point', tail: 'bushy', mane: shade(c, -0.55), horns: c === '#eceae4' ? 'one' : undefined });
    case 'caballo-alado':
      return beast({ body: c, length: 0.8, height: 0.5, girth: 0.28, neck: 0.24, snout: 1.4, ears: 'point', tail: 'bushy', mane: '#d9d0bd', wings: '#ffffff' });
    case 'ciervo':
      return beast({ body: c, belly: shade(c, 0.4), length: 0.72, height: 0.5, girth: 0.23, neck: 0.2, snout: 1, ears: 'point', horns: 'antlers', tail: 'short' });
    case 'jabali':
      return beast({ body: c, length: 0.8, height: 0.32, girth: 0.34, snout: 1.3, ears: 'point', tusks: true, tail: 'thin' });
    case 'elefante':
      return beast({ body: c, length: 0.84, height: 0.5, girth: 0.44, snout: 0.4, ears: 'big', tusks: true, trunk: true, tail: 'thin' });
    case 'rinoceronte':
      return beast({ body: c, length: 0.9, height: 0.38, girth: 0.4, snout: 1.4, ears: 'point', horns: 'nose', tail: 'thin' });
    case 'grifo':
      return beast({ body: c, length: 0.82, height: 0.42, girth: 0.28, neck: 0.12, ears: 'point', beak: '#e3b23a', tail: 'thin', wings: shade(c, 0.35) });
    case 'centauro':
      return centaur(c);
    case 'ave':
      return bird(c);
    case 'serpiente':
      return snake(c);
    case 'hidra':
      return hydra(c);
    case 'pez':
      return fish(c);
    case 'pulpo':
      return octopus(c);
    case 'insecto':
      return bug(c);
    case 'escorpion':
      return clawed(c, true);
    case 'cangrejo':
      return clawed(c, false);
    case 'reptil':
      return reptile(c);
    case 'dinosaurio':
      return dinosaur(c);
    case 'rana':
      return frog(c);
    case 'tortuga':
      return turtle(c);
    case 'gusano':
      return worm(c);
    case 'murcielago':
      return bat(c);
    case 'simio':
      return ape(c);
    case 'fuego':
    case 'agua':
    case 'aire':
    case 'tierra':
      return elemental(key, c);
    case 'golem': {
      const g = new THREE.Group();
      rocks(g, c, true);
      return g;
    }
    case 'cieno':
      return ooze(c);
    case 'planta':
      return tree(c);
    case 'hongo':
      return mushroom(c);
    case 'fantasma':
      return ghost(c);
    case 'manto':
      return cloak(c);
    case 'espada':
      return flyingSword();
    case 'enjambre':
      return swarm(c);
    default:
      return null;
  }
}
