// Miniaturas procedurales para el tablero 3D. Todo se construye con primitivas de three.js
// para una huella de 1×1 casilla (1 unidad); Board3D escala el resultado según el tamaño de la ficha.
// El suelo de la figura está en y = 0 (encima de la peana).
import * as THREE from 'three';
import { buildCreature, featherWings } from './creatures.ts';
import { add, box, cone, cyl, mat, sph } from './prims.ts';

const METAL = '#9aa3ad';
const STEEL = '#c9d0d6';
const WOOD = '#7a5233';
const DARK_WOOD = '#4e3320';
const LEATHER = '#5a3a22';
const GOLD = '#d1a23a';
const BONE = '#e9e1c9';

// ---------- Razas ----------

export interface RaceSpec {
  height: number; // altura total relativa (humano = 1)
  width: number; // anchura relativa
  skin: string;
  hair: string | null;
  ears?: 'pointed' | 'small' | 'big';
  beard?: string;
  tusks?: boolean;
  horns?: 'curved' | 'back' | 'bull';
  snout?: 'reptile' | 'hyena' | 'bull' | 'rat';
  tail?: string;
  bigNose?: boolean;
}

const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function raceSpec(race: string): RaceSpec {
  const r = strip(race);
  if (r.includes('enan')) return { height: 0.74, width: 1.3, skin: '#d9a77f', hair: '#7b3f1d', beard: '#7b3f1d' };
  if (r.includes('mediano') || r.includes('halfling')) return { height: 0.6, width: 0.95, skin: '#e2b48d', hair: '#5a3a1e' };
  if (r.includes('gnom')) return { height: 0.56, width: 0.9, skin: '#e8b996', hair: '#e3e3e3', ears: 'small', bigNose: true };
  if (r.includes('semiorc') || r.includes('orc')) return { height: 1.05, width: 1.25, skin: '#7f9a62', hair: '#1f1a16', tusks: true };
  if (r.includes('tiefling')) return { height: 1.0, width: 1, skin: '#b3443b', hair: '#241826', horns: 'curved', tail: '#b3443b' };
  if (r.includes('draco') || r.includes('dragon')) return { height: 1.07, width: 1.15, skin: '#b0793a', hair: null, snout: 'reptile', horns: 'back', tail: '#b0793a' };
  if (r.includes('semielf')) return { height: 1.0, width: 0.95, skin: '#e8c19f', hair: '#3b2a1a', ears: 'small' };
  if (r.includes('elf')) return { height: 1.04, width: 0.88, skin: '#f0d2b6', hair: '#e6d58f', ears: 'pointed' };
  return { height: 1, width: 1, skin: '#d8a985', hair: '#3a2717' };
}

// ---------- Figura humanoide ----------

export interface HumanoidSpec extends RaceSpec {
  cloth: string; // color principal (túnica, capa)
  pants?: string;
  armor?: 'plate' | 'chain' | 'leather' | null;
  hood?: string;
  hat?: 'wizard' | 'feather' | 'helmet' | 'crown-leaves';
  robe?: boolean;
  bald?: boolean;
  bareArms?: boolean;
  right?: Weapon;
  left?: Weapon;
  back?: 'quiver' | 'cloak' | 'wings';
  feathers?: string; // alas de plumas de ese color, en vez de membranosas
  holySymbol?: boolean;
  bones?: boolean; // esqueleto
  glowEyes?: string;
  hunch?: number; // inclinación hacia delante (radianes)
  armsForward?: boolean; // zombis
  armScale?: number; // trols: brazos largos
}

type Weapon =
  | 'sword' | 'greatsword' | 'axe' | 'greataxe' | 'dagger' | 'mace' | 'hammer' | 'staff' | 'druid-staff' | 'bow' | 'crossbow'
  | 'spear' | 'shield' | 'tower-shield' | 'scimitar' | 'club' | 'morningstar' | 'lute' | 'orb' | 'tome' | 'claws';

function weapon(kind: Weapon, scale: number): THREE.Group {
  const g = new THREE.Group();
  const s = scale;
  switch (kind) {
    case 'sword':
    case 'scimitar':
      add(g, box(0.035 * s, 0.42 * s, 0.012 * s), mat(STEEL, { metal: 0.8, rough: 0.3 }), [0, 0.26 * s, 0], [0, 0, kind === 'scimitar' ? 0.12 : 0]);
      add(g, box(0.13 * s, 0.025 * s, 0.03 * s), mat(GOLD, { metal: 0.6 }), [0, 0.05 * s, 0]);
      add(g, cyl(0.014 * s, 0.014 * s, 0.09 * s), mat(LEATHER), [0, 0, 0]);
      break;
    case 'greatsword':
      add(g, box(0.05 * s, 0.62 * s, 0.014 * s), mat(STEEL, { metal: 0.8, rough: 0.3 }), [0, 0.38 * s, 0]);
      add(g, box(0.18 * s, 0.03 * s, 0.035 * s), mat(METAL, { metal: 0.6 }), [0, 0.06 * s, 0]);
      add(g, cyl(0.016 * s, 0.016 * s, 0.14 * s), mat(LEATHER), [0, -0.02 * s, 0]);
      break;
    case 'dagger':
      add(g, box(0.025 * s, 0.17 * s, 0.01 * s), mat(STEEL, { metal: 0.8, rough: 0.3 }), [0, 0.1 * s, 0]);
      add(g, box(0.07 * s, 0.02 * s, 0.02 * s), mat(METAL), [0, 0.02 * s, 0]);
      break;
    case 'axe':
    case 'greataxe': {
      const long = kind === 'greataxe' ? 1.5 : 1;
      add(g, cyl(0.016 * s, 0.016 * s, 0.5 * s * long), mat(WOOD), [0, 0.18 * s * long, 0]);
      add(g, box(0.16 * s * long, 0.13 * s * long, 0.02 * s), mat(STEEL, { metal: 0.7, rough: 0.35 }), [0.07 * s, 0.38 * s * long, 0]);
      if (kind === 'greataxe') add(g, box(0.16 * s * long, 0.13 * s * long, 0.02 * s), mat(STEEL, { metal: 0.7, rough: 0.35 }), [-0.07 * s, 0.38 * s * long, 0]);
      break;
    }
    case 'mace':
    case 'morningstar':
    case 'hammer':
      add(g, cyl(0.016 * s, 0.016 * s, 0.36 * s), mat(WOOD), [0, 0.14 * s, 0]);
      if (kind === 'hammer') add(g, box(0.15 * s, 0.08 * s, 0.08 * s), mat(METAL, { metal: 0.7 }), [0, 0.33 * s, 0]);
      else {
        add(g, sph(0.065 * s, 10), mat(METAL, { metal: 0.7 }), [0, 0.34 * s, 0]);
        if (kind === 'morningstar')
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            add(g, cone(0.018 * s, 0.06 * s, 6), mat(METAL, { metal: 0.7 }), [Math.cos(a) * 0.07 * s, 0.34 * s, Math.sin(a) * 0.07 * s], [Math.sin(a) * 1.57, 0, -Math.cos(a) * 1.57]);
          }
      }
      break;
    case 'club':
      add(g, cyl(0.06 * s, 0.025 * s, 0.5 * s, 8), mat(DARK_WOOD), [0, 0.2 * s, 0]);
      break;
    case 'staff':
      add(g, cyl(0.016 * s, 0.018 * s, 1.05 * s), mat(WOOD), [0, 0.3 * s, 0]);
      add(g, sph(0.05 * s, 12), mat('#7fd3ff', { emissive: '#3aa0ff' }), [0, 0.86 * s, 0]);
      break;
    case 'druid-staff':
      add(g, cyl(0.018 * s, 0.022 * s, 1.0 * s), mat(DARK_WOOD), [0, 0.28 * s, 0]);
      for (let i = 0; i < 4; i++) add(g, sph(0.045 * s, 8), mat('#4f8a3a'), [Math.cos(i * 1.6) * 0.05 * s, 0.8 * s + i * 0.02 * s, Math.sin(i * 1.6) * 0.05 * s]);
      break;
    case 'bow': {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.28 * s, 0.012 * s, 6, 20, Math.PI * 0.9), mat(WOOD));
      arc.rotation.set(0, Math.PI / 2, Math.PI / 2 + Math.PI * 0.05);
      arc.position.y = 0.12 * s;
      arc.castShadow = true;
      g.add(arc);
      add(g, cyl(0.003 * s, 0.003 * s, 0.55 * s, 4), mat('#ddd'), [0, 0.12 * s, -0.04 * s]);
      break;
    }
    case 'crossbow':
      add(g, box(0.05 * s, 0.05 * s, 0.34 * s), mat(WOOD), [0, 0.05 * s, 0.1 * s]);
      add(g, box(0.34 * s, 0.025 * s, 0.03 * s), mat(DARK_WOOD), [0, 0.05 * s, 0.24 * s]);
      break;
    case 'spear':
      add(g, cyl(0.014 * s, 0.014 * s, 1.1 * s), mat(WOOD), [0, 0.3 * s, 0]);
      add(g, cone(0.035 * s, 0.14 * s, 8), mat(STEEL, { metal: 0.7 }), [0, 0.92 * s, 0]);
      break;
    case 'shield':
      add(g, cyl(0.16 * s, 0.16 * s, 0.03 * s, 18), mat(WOOD), [0, 0, 0], [Math.PI / 2, 0, 0]);
      add(g, cyl(0.05 * s, 0.05 * s, 0.045 * s, 12), mat(METAL, { metal: 0.7 }), [0, 0, 0.012 * s], [Math.PI / 2, 0, 0]);
      add(g, new THREE.TorusGeometry(0.16 * s, 0.012 * s, 6, 24), mat(METAL, { metal: 0.7 }));
      break;
    case 'tower-shield':
      add(g, box(0.3 * s, 0.42 * s, 0.03 * s), mat('#8b1e1e'), [0, 0.04 * s, 0]);
      add(g, box(0.05 * s, 0.3 * s, 0.035 * s), mat(GOLD, { metal: 0.6 }), [0, 0.06 * s, 0.005 * s]);
      add(g, box(0.2 * s, 0.05 * s, 0.035 * s), mat(GOLD, { metal: 0.6 }), [0, 0.12 * s, 0.005 * s]);
      break;
    case 'lute':
      add(g, sph(0.09 * s, 12), mat(WOOD), [0, 0, 0]).scale.set(1, 1.2, 0.5);
      add(g, box(0.035 * s, 0.26 * s, 0.025 * s), mat(DARK_WOOD), [0, 0.2 * s, 0]);
      break;
    case 'orb':
      add(g, sph(0.07 * s, 14), mat('#c77dff', { emissive: '#8a2be2' }), [0, 0.12 * s, 0.05 * s]);
      break;
    case 'tome':
      add(g, box(0.14 * s, 0.18 * s, 0.05 * s), mat('#3b2a5a'), [0, 0.06 * s, 0.04 * s]);
      add(g, box(0.12 * s, 0.16 * s, 0.055 * s), mat('#efe2c3'), [0.01 * s, 0.06 * s, 0.04 * s]);
      break;
    case 'claws':
      for (let i = -1; i <= 1; i++) add(g, cone(0.012 * s, 0.08 * s, 5), mat(BONE), [i * 0.025 * s, -0.04 * s, 0.03 * s], [Math.PI * 0.8, 0, 0]);
      break;
  }
  return g;
}

export function buildHumanoid(h: HumanoidSpec): THREE.Group {
  const root = new THREE.Group();
  const fig = new THREE.Group();
  root.add(fig);
  const H = h.height;
  const W = h.width;
  const legH = 0.36 * H;
  const torsoH = 0.32 * H;
  const headR = 0.11 * (0.55 + 0.45 * H) * (h.height < 0.7 ? 1.15 : 1);
  const hipY = legH;
  const skin = mat(h.skin, { rough: 0.6 });
  const cloth = mat(h.cloth);
  const pants = mat(h.pants ?? '#3b2c22');
  const armorMat = h.armor === 'plate' ? mat(STEEL, { metal: 0.75, rough: 0.3 }) : h.armor === 'chain' ? mat(METAL, { metal: 0.6, rough: 0.5 }) : h.armor === 'leather' ? mat(LEATHER) : cloth;
  const boneMat = mat(BONE, { rough: 0.8 });

  // Piernas
  const legW = 0.055 * W;
  for (const sx of [-1, 1]) {
    if (h.bones) {
      add(fig, cyl(0.022, 0.022, legH * 0.95, 6), boneMat, [sx * 0.07 * W, legH / 2, 0]);
    } else if (!h.robe) {
      add(fig, cyl(legW, legW * 0.85, legH, 10), pants, [sx * 0.075 * W, legH / 2, 0]);
      add(fig, box(legW * 2.1, 0.05, 0.14), mat(LEATHER), [sx * 0.075 * W, 0.025, 0.025]);
    }
  }
  if (h.robe) add(fig, cone(0.2 * W, legH + 0.04, 16), cloth, [0, legH / 2, 0]);

  // Torso (ligeramente inclinado si hunch)
  const torso = new THREE.Group();
  torso.position.y = hipY;
  torso.rotation.x = h.hunch ?? 0;
  fig.add(torso);
  if (h.bones) {
    add(torso, cyl(0.025, 0.025, torsoH, 6), boneMat, [0, torsoH / 2, 0]);
    for (let i = 0; i < 4; i++) add(torso, new THREE.TorusGeometry(0.08 * W, 0.012, 5, 14), boneMat, [0, torsoH * (0.35 + i * 0.15), 0], [Math.PI / 2, 0, 0]);
  } else {
    add(torso, cyl(0.15 * W, 0.13 * W, torsoH, 14), h.armor ? armorMat : cloth, [0, torsoH / 2, 0]);
    add(torso, cyl(0.135 * W, 0.135 * W, 0.04, 14), mat(LEATHER), [0, 0.03, 0]); // cinturón
    if (h.armor === 'plate') add(torso, sph(0.075 * W, 10), armorMat, [-0.16 * W, torsoH - 0.02, 0]).scale.set(1, 0.7, 1);
    if (h.armor === 'plate') add(torso, sph(0.075 * W, 10), armorMat, [0.16 * W, torsoH - 0.02, 0]).scale.set(1, 0.7, 1);
    if (h.holySymbol) add(torso, cyl(0.045, 0.045, 0.012, 14), mat(GOLD, { metal: 0.8, rough: 0.3 }), [0, torsoH * 0.62, 0.14 * W], [Math.PI / 2, 0, 0]);
  }

  // Cabeza
  const head = new THREE.Group();
  head.position.y = torsoH + headR * 0.95;
  torso.add(head);
  add(head, sph(headR, 18), h.bones ? boneMat : skin);
  const eyeY = headR * 0.15;
  const eyeMat = h.glowEyes ? mat(h.glowEyes, { emissive: h.glowEyes }) : mat('#1a1410');
  for (const sx of [-1, 1]) add(head, sph(headR * 0.13, 6), eyeMat, [sx * headR * 0.38, eyeY, headR * 0.88]);
  if (h.snout) {
    const sc = h.snout === 'rat' ? 0.55 : h.snout === 'bull' ? 0.7 : 0.75;
    add(head, box(headR * 0.9 * sc + 0.03, headR * 0.7, headR * 1.2), h.bones ? boneMat : skin, [0, -headR * 0.25, headR * 0.85]);
    if (h.snout === 'bull') add(head, box(headR * 1.0, headR * 0.5, headR * 0.3), mat('#3a2a20'), [0, -headR * 0.35, headR * 1.45]);
  }
  if (h.bigNose) add(head, sph(headR * 0.3, 8), skin, [0, -headR * 0.05, headR * 1.0]);
  if (h.tusks) for (const sx of [-1, 1]) add(head, cone(headR * 0.1, headR * 0.35, 6), mat(BONE), [sx * headR * 0.35, -headR * 0.35, headR * 0.85]);
  if (h.ears === 'pointed' || h.ears === 'small' || h.ears === 'big') {
    const len = h.ears === 'pointed' ? 0.6 : h.ears === 'big' ? 0.9 : 0.35;
    for (const sx of [-1, 1]) add(head, cone(headR * 0.18, headR * len, 6), skin, [sx * headR * (0.95 + len * 0.3), headR * 0.1, 0], [0, 0, -sx * 1.25]);
  }
  if (h.horns === 'curved')
    for (const sx of [-1, 1]) add(head, cone(headR * 0.18, headR * 0.8, 8), mat('#2a1d1a'), [sx * headR * 0.5, headR * 0.85, -headR * 0.1], [-0.5, 0, -sx * 0.5]);
  if (h.horns === 'back')
    for (const sx of [-1, 1]) add(head, cone(headR * 0.12, headR * 0.9, 8), mat('#e8d8b0'), [sx * headR * 0.4, headR * 0.6, -headR * 0.6], [-1.1, 0, -sx * 0.2]);
  if (h.horns === 'bull')
    for (const sx of [-1, 1]) add(head, cone(headR * 0.16, headR * 1.1, 8), mat('#efe6cf'), [sx * headR * 1.05, headR * 0.55, 0], [0, 0, -sx * 1.0]);
  if (h.hair && !h.bald && !h.hood && h.hat !== 'helmet') {
    const hair = add(head, sph(headR * 1.06, 16), mat(h.hair, { rough: 0.9 }), [0, headR * 0.12, -headR * 0.08]);
    hair.scale.set(1, 0.85, 1);
  }
  if (h.beard) add(head, cone(headR * 0.75, headR * 1.3, 10), mat(h.beard, { rough: 0.95 }), [0, -headR * 0.85, headR * 0.55], [Math.PI + 0.25, 0, 0]);
  if (h.hood) {
    add(head, sph(headR * 1.2, 14), mat(h.hood), [0, headR * 0.12, -headR * 0.15]).scale.set(1, 1.05, 1.05);
    add(head, cone(headR * 0.6, headR * 0.7, 10), mat(h.hood), [0, headR * 0.9, -headR * 0.55], [-0.9, 0, 0]);
  }
  if (h.hat === 'wizard') {
    add(head, cyl(headR * 1.7, headR * 1.7, headR * 0.12, 20), mat(h.cloth), [0, headR * 0.65, 0]);
    add(head, cone(headR * 0.95, headR * 2.6, 16), mat(h.cloth), [0, headR * 1.95, -headR * 0.1], [-0.18, 0, 0]);
  }
  if (h.hat === 'feather') {
    add(head, cyl(headR * 1.5, headR * 1.5, headR * 0.1, 18), mat('#5a2d6e'), [0, headR * 0.7, 0]);
    add(head, cyl(headR * 0.9, headR * 1.0, headR * 0.5, 16), mat('#5a2d6e'), [0, headR * 0.95, 0]);
    add(head, cone(headR * 0.15, headR * 1.6, 6), mat('#e6c34a'), [headR * 0.8, headR * 1.3, -headR * 0.4], [-0.6, 0, -0.6]);
  }
  if (h.hat === 'helmet') {
    add(head, sph(headR * 1.12, 16, ), mat(STEEL, { metal: 0.75, rough: 0.3 }), [0, headR * 0.1, 0]).scale.set(1, 1.05, 1.05);
    add(head, box(headR * 0.25, headR * 1.0, headR * 0.2), mat(STEEL, { metal: 0.75, rough: 0.3 }), [0, -headR * 0.15, headR * 1.0]);
  }
  if (h.hat === 'crown-leaves')
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      add(head, sph(headR * 0.25, 6), mat('#4f8a3a'), [Math.cos(a) * headR * 0.95, headR * 0.55, Math.sin(a) * headR * 0.95]);
    }

  // Brazos
  const armLen = 0.3 * H * (h.armScale ?? 1);
  const arm = (side: -1 | 1, w?: Weapon) => {
    const g = new THREE.Group();
    g.position.set(side * 0.19 * W, torsoH - 0.03, 0);
    g.rotation.x = h.armsForward ? -1.35 : w ? -0.55 : 0;
    g.rotation.z = side * (w ? 0.12 : 0.18);
    torso.add(g);
    const m = h.bones ? boneMat : h.bareArms ? skin : h.armor === 'plate' ? armorMat : cloth;
    add(g, cyl(0.045 * W, 0.04 * W, armLen, 10), m, [0, -armLen / 2, 0]);
    add(g, sph(0.045 * W, 8), h.bones ? boneMat : h.armor === 'plate' ? armorMat : skin, [0, -armLen, 0]);
    if (w) {
      const wg = weapon(w, Math.max(0.75, H));
      wg.position.set(0, -armLen, 0.02);
      if (w === 'shield' || w === 'tower-shield') {
        wg.rotation.x = 0.55;
        wg.position.z = 0.09;
        wg.position.x = side * 0.04;
      } else if (w === 'bow') {
        wg.rotation.x = 0.55;
      } else if (w === 'orb' || w === 'tome' || w === 'lute' || w === 'claws') {
        wg.rotation.x = 0.55;
      } else {
        wg.rotation.x = 1.2; // apuntando hacia delante y arriba
      }
      g.add(wg);
    }
  };
  arm(1, h.right);
  arm(-1, h.left);

  // Espalda
  if (h.back === 'quiver') {
    add(torso, cyl(0.045, 0.045, 0.3, 10), mat(LEATHER), [0.06, torsoH * 0.7, -0.14 * W], [0.3, 0, 0.3]);
    for (let i = 0; i < 3; i++) add(torso, cyl(0.006, 0.006, 0.1, 4), mat('#f0f0f0'), [0.04 + i * 0.02, torsoH * 0.7 + 0.18, -0.17 * W], [0.3, 0, 0.3]);
  }
  if (h.back === 'cloak') add(torso, box(0.3 * W, torsoH + legH * 0.7, 0.025), mat(h.hood ?? h.cloth), [0, torsoH - (torsoH + legH * 0.7) / 2 + 0.02, -0.15 * W], [0.08, 0, 0]);
  if (h.back === 'wings' && h.feathers) featherWings(torso, h.feathers, torsoH * 0.85, -0.16, 0.36);
  else if (h.back === 'wings')
    for (const sx of [-1, 1]) {
      const wing = add(torso, new THREE.ConeGeometry(0.28, 0.5, 3), mat('#3a1416'), [sx * 0.25, torsoH * 0.8, -0.15], [0.3, 0, sx * 1.1]);
      wing.scale.set(1, 1, 0.1);
    }
  if (h.tail) {
    const tail = add(fig, cone(0.04 * W, 0.45 * H, 8), mat(h.tail), [0, hipY * 0.75, -0.2 * W], [-1.9, 0, 0]);
    tail.castShadow = true;
  }
  return root;
}

// ---------- Clases ----------

export function classGear(className: string): Partial<HumanoidSpec> {
  const c = strip(className);
  if (c.includes('barbar')) return { right: 'greataxe', bareArms: true, armor: 'leather', back: undefined };
  if (c.includes('bardo')) return { right: 'lute', left: 'dagger', hat: 'feather' };
  if (c.includes('brujo')) return { right: 'orb', left: 'tome', robe: true, hood: '#2b1a3a' };
  if (c.includes('clerig')) return { right: 'mace', left: 'shield', armor: 'chain', holySymbol: true };
  if (c.includes('druid')) return { right: 'druid-staff', robe: true, hat: 'crown-leaves' };
  if (c.includes('explorador') || c.includes('ranger')) return { right: 'bow', armor: 'leather', back: 'quiver', hood: '#3f5a2e' };
  if (c.includes('guerrer')) return { right: 'sword', left: 'shield', armor: 'chain' };
  if (c.includes('hechicer')) return { right: 'orb', robe: true };
  if (c.includes('mago')) return { right: 'staff', robe: true, hat: 'wizard' };
  if (c.includes('monje')) return { bald: true, robe: true, right: undefined };
  if (c.includes('paladin')) return { right: 'hammer', left: 'tower-shield', armor: 'plate', hat: 'helmet' };
  if (c.includes('picaro') || c.includes('rogue')) return { right: 'dagger', left: 'dagger', armor: 'leather', hood: '#2a2a2e', back: 'cloak' };
  return {};
}

/** Miniatura de un personaje: complexión por raza y equipo por clase; `color` tiñe la ropa. */
export function buildCharacter(race: string, className: string, color: string): THREE.Group {
  return buildHumanoid({ ...raceSpec(race), cloth: color, ...classGear(className) });
}

// ---------- Criaturas ----------

function quadruped(o: { body: string; length: number; height: number; head: 'wolf' | 'bear' | 'rat' | 'owlbear' | 'dragon'; belly?: string; tail?: boolean; wings?: string; horns?: boolean }) {
  const g = new THREE.Group();
  const m = mat(o.body, { rough: 0.85 });
  const L = o.length;
  const Hh = o.height;
  const legH = Hh * 0.45;
  const body = add(g, sph(0.5, 16), m, [0, legH + Hh * 0.22, 0]);
  body.scale.set(Hh * 0.62, Hh * 0.5, L * 0.9);
  if (o.belly) add(g, sph(0.5, 12), mat(o.belly), [0, legH + Hh * 0.16, 0]).scale.set(Hh * 0.5, Hh * 0.38, L * 0.75);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) add(g, cyl(Hh * 0.07, Hh * 0.06, legH + 0.05, 8), m, [sx * Hh * 0.2, legH / 2, sz * L * 0.3]);
  const head = new THREE.Group();
  head.position.set(0, legH + Hh * 0.42, L * 0.5);
  g.add(head);
  const hr = Hh * (o.head === 'bear' || o.head === 'owlbear' ? 0.24 : o.head === 'dragon' ? 0.2 : 0.2);
  add(head, sph(hr, 14), m);
  const eye = mat('#ffcf4a', { emissive: o.head === 'dragon' ? '#ff9a1a' : '#000000' });
  for (const sx of [-1, 1]) add(head, sph(hr * 0.13, 6), eye, [sx * hr * 0.45, hr * 0.3, hr * 0.78]);
  if (o.head === 'wolf' || o.head === 'rat' || o.head === 'dragon') {
    add(head, cone(hr * 0.55, hr * 1.6, 10), m, [0, -hr * 0.1, hr * 1.2], [Math.PI / 2, 0, 0]);
    if (o.head !== 'dragon') for (const sx of [-1, 1]) add(head, cone(hr * 0.25, hr * (o.head === 'rat' ? 0.4 : 0.7), 6), m, [sx * hr * 0.5, hr * 0.85, -hr * 0.1]);
  }
  if (o.head === 'bear') {
    add(head, box(hr * 0.8, hr * 0.6, hr * 0.8), m, [0, -hr * 0.2, hr * 0.8]);
    add(head, sph(hr * 0.15, 6), mat('#1a1410'), [0, -hr * 0.05, hr * 1.22]);
    for (const sx of [-1, 1]) add(head, sph(hr * 0.28, 8), m, [sx * hr * 0.7, hr * 0.75, 0]);
  }
  if (o.head === 'owlbear') {
    add(head, sph(hr * 1.02, 12), mat('#c9b48a'), [0, 0.01, 0.02]).scale.set(1, 1, 0.9);
    add(head, cone(hr * 0.3, hr * 0.7, 8), mat('#e3c23a'), [0, -hr * 0.15, hr * 1.05], [Math.PI / 2 + 0.4, 0, 0]);
    for (const sx of [-1, 1]) add(head, cone(hr * 0.2, hr * 0.6, 6), mat('#6a4a2a'), [sx * hr * 0.6, hr * 0.95, 0], [0, 0, -sx * 0.4]);
  }
  if (o.horns) for (const sx of [-1, 1]) add(head, cone(hr * 0.15, hr * 1.2, 8), mat('#efe6cf'), [sx * hr * 0.45, hr * 0.8, -hr * 0.5], [-1.0, 0, -sx * 0.25]);
  if (o.tail) add(g, cone(Hh * 0.08, L * (o.head === 'dragon' ? 1.0 : 0.6), 8), m, [0, legH + Hh * 0.15, -L * 0.75], [-Math.PI / 2 - 0.2, 0, 0]);
  if (o.wings)
    for (const sx of [-1, 1]) {
      const w = add(g, new THREE.ConeGeometry(L * 0.5, L * 0.75, 3), mat(o.wings, { rough: 0.9 }), [sx * L * 0.42, legH + Hh * 0.62, -L * 0.05], [0.2, 0, sx * 1.25]);
      w.scale.set(1, 1, 0.08);
    }
  if (o.head === 'dragon') {
    head.position.y += Hh * 0.25;
    add(g, cyl(Hh * 0.1, Hh * 0.15, Hh * 0.5, 10), m, [0, legH + Hh * 0.5, L * 0.38], [0.6, 0, 0]);
  }
  return g;
}

function spider() {
  const g = new THREE.Group();
  const m = mat('#2b2420', { rough: 0.6 });
  add(g, sph(0.22, 14), m, [0, 0.3, -0.12]).scale.set(1, 0.85, 1.25);
  add(g, sph(0.13, 12), m, [0, 0.28, 0.17]);
  const eye = mat('#ff3b30', { emissive: '#ff1a10' });
  for (let i = 0; i < 4; i++) add(g, sph(0.018, 6), eye, [(i - 1.5) * 0.04, 0.33, 0.29]);
  for (const sx of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const z = 0.15 - i * 0.1;
      const upper = add(g, cyl(0.018, 0.018, 0.3, 6), m, [sx * 0.2, 0.36, z], [0, 0, sx * 1.0]);
      upper.rotation.y = sx * (i - 1.5) * 0.25;
      add(g, cyl(0.016, 0.01, 0.36, 6), m, [sx * 0.42, 0.18, z + (i - 1.5) * 0.03], [0, 0, -sx * 0.35]);
    }
  return g;
}

function gelatinousCube() {
  const g = new THREE.Group();
  add(g, box(0.92, 0.92, 0.92), mat('#7fe0a0', { opacity: 0.45, rough: 0.1 }), [0, 0.46, 0]).castShadow = false;
  add(g, sph(0.09, 10), mat(BONE), [0.15, 0.35, 0.1]);
  add(g, cyl(0.02, 0.02, 0.35, 6), mat(BONE), [-0.2, 0.5, -0.1], [0.4, 0.3, 1.1]);
  add(g, box(0.08, 0.2, 0.02), mat(STEEL, { metal: 0.8 }), [0.05, 0.6, -0.2], [0.4, 0.2, 0.8]);
  return g;
}

function mimic() {
  const g = new THREE.Group();
  add(g, box(0.62, 0.32, 0.42), mat(WOOD), [0, 0.16, 0]);
  const lid = new THREE.Group();
  lid.position.set(0, 0.32, -0.21);
  lid.rotation.x = -0.6;
  g.add(lid);
  add(lid, box(0.64, 0.12, 0.44), mat(WOOD), [0, 0.06, 0.21]);
  add(lid, box(0.66, 0.03, 0.03), mat(GOLD, { metal: 0.6 }), [0, 0.06, 0.43]);
  for (let i = 0; i < 7; i++) {
    add(g, cone(0.03, 0.08, 5), mat(BONE), [-0.27 + i * 0.09, 0.36, 0.18], [0, 0, 0]);
    add(lid, cone(0.03, 0.08, 5), mat(BONE), [-0.27 + i * 0.09, -0.03, 0.39], [Math.PI, 0, 0]);
  }
  add(g, box(0.12, 0.03, 0.35), mat('#b33a4a', { rough: 0.4 }), [0, 0.34, 0.3], [0.5, 0, 0]);
  add(g, box(0.66, 0.03, 0.03), mat(GOLD, { metal: 0.6 }), [0, 0.3, 0.21]);
  return g;
}

/** Miniatura de un monstruo según su aspecto (`lookOf`). `tint` es el color propio de la criatura; `color`, el de la ficha. */
export function buildMonster(key: string, color: string, tint?: string): THREE.Group {
  const H = (o: Partial<HumanoidSpec> & Pick<HumanoidSpec, 'height' | 'width' | 'skin' | 'cloth'>) => buildHumanoid({ hair: null, ...o });
  const c = tint ?? color;
  switch (key) {
    case 'dragon':
      return quadruped({ body: c, belly: shadeHex(c, 0.35), length: 0.95, height: 0.6, head: 'dragon', tail: true, wings: shadeHex(c, -0.35), horns: true });
    case 'licantropo':
      return H({ height: 1.05, width: 1.15, skin: c, cloth: '#3a2f28', snout: 'hyena', ears: 'pointed', right: 'claws', left: 'claws', hunch: 0.3, bareArms: true, tail: c });
    case 'lagarto-humano':
      return H({ height: 1, width: 1.08, skin: c, cloth: '#5b4a2e', snout: 'reptile', tail: c, right: 'spear', left: 'shield', bareArms: true });
    case 'sirenido':
      return H({ height: 1, width: 1, skin: c, cloth: '#2f5a5c', snout: 'reptile', right: 'spear', ears: 'pointed', bareArms: true, tail: c });
    case 'bruja':
      return H({ height: 0.95, width: 0.95, skin: '#8a9a6a', hair: '#b8b4ac', cloth: '#3a2f3e', robe: true, right: 'claws', left: 'claws', hunch: 0.35, bigNose: true });
    case 'arpia':
      return H({ height: 0.95, width: 0.9, skin: '#c9a58a', hair: '#4a3a4a', cloth: c, right: 'claws', left: 'claws', back: 'wings', feathers: '#7a5a48', bareArms: true });
    case 'medusa':
      return H({ height: 1, width: 0.95, skin: '#8aa06a', hair: '#3f6a3a', cloth: '#6a5a3a', robe: true, right: 'bow', glowEyes: '#e8ff7a' });
    case 'demonio':
      return H({ height: 1.08, width: 1.2, skin: c, cloth: '#2a1512', horns: 'curved', tail: c, right: 'claws', left: 'claws', back: 'wings', bareArms: true, glowEyes: '#ffcf4a' });
    case 'diablillo':
      return H({ height: 0.6, width: 0.9, skin: c, cloth: '#2a1d1a', horns: 'back', tail: c, right: 'claws', left: 'claws', back: 'wings', ears: 'pointed', bareArms: true, glowEyes: '#ffcf4a' });
    case 'gargola':
      return H({ height: 0.95, width: 1.1, skin: c, cloth: shadeHex(c, -0.2), horns: 'curved', tail: c, right: 'claws', left: 'claws', back: 'wings', bareArms: true, hunch: 0.25 });
    case 'angel':
      return H({ height: 1.08, width: 1.05, skin: '#e8c9a8', hair: '#e8d38a', cloth: '#efe9da', armor: 'plate', right: 'sword', back: 'wings', feathers: '#ffffff', glowEyes: '#fff2b0' });
    case 'genio':
      return H({ height: 1.05, width: 1.2, skin: c, hair: '#1a1410', cloth: '#c9a04a', bareArms: true, right: 'scimitar' });
    case 'hada':
      return H({ height: 0.7, width: 0.85, skin: '#d9c79a', hair: '#7a4a2a', cloth: c, ears: 'pointed', right: 'bow', back: 'wings', feathers: '#d8f0c8' });
    default: {
      const made = buildCreature(key, c);
      if (made) return made;
    }
  }
  switch (key) {
    case 'goblin':
      return H({ height: 0.6, width: 0.9, skin: '#6e9a3e', cloth: '#5b4a2e', ears: 'big', right: 'scimitar', armor: 'leather', bigNose: true });
    case 'kobold':
      return H({ height: 0.55, width: 0.85, skin: '#a0522d', cloth: '#5b4a2e', snout: 'reptile', tail: '#a0522d', right: 'dagger', horns: 'back' });
    case 'bandido':
      return H({ height: 1, width: 1, skin: '#d8a985', hair: '#2a1d14', cloth: '#6b3b2a', hood: '#3a2a20', right: 'scimitar', left: 'dagger' });
    case 'capitan-bandido':
      return H({ height: 1.02, width: 1.05, skin: '#c99872', hair: '#1a1410', beard: '#1a1410', cloth: '#7a1f1f', right: 'scimitar', left: 'dagger', back: 'cloak', armor: 'leather' });
    case 'guardia':
      return H({ height: 1, width: 1.02, skin: '#d8a985', cloth: '#2f4a7a', armor: 'chain', hat: 'helmet', right: 'spear', left: 'shield' });
    case 'sectario':
      return H({ height: 1, width: 0.95, skin: '#d8b090', cloth: '#5a1414', robe: true, hood: '#3a0c0c', right: 'dagger', glowEyes: '#ff4a2a' });
    case 'hobgoblin':
      return H({ height: 1, width: 1.05, skin: '#c4572c', hair: '#1a1410', cloth: '#3a2a2a', armor: 'chain', right: 'sword', left: 'shield', ears: 'small' });
    case 'bugbear':
      return H({ height: 1.12, width: 1.2, skin: '#8a5a2b', hair: '#5a3a1a', cloth: '#4a3a2a', armor: 'leather', right: 'morningstar', ears: 'big', hunch: 0.15 });
    case 'gnoll':
      return H({ height: 1.1, width: 1.05, skin: '#b99a52', cloth: '#4a3a2a', snout: 'hyena', ears: 'pointed', right: 'spear', armor: 'leather', hunch: 0.2 });
    case 'orco':
      return H({ height: 1.05, width: 1.25, skin: '#6f8a4e', hair: '#1a1410', cloth: '#4a2f1f', tusks: true, right: 'greataxe', armor: 'leather' });
    case 'ogro':
      return H({ height: 0.95, width: 1.5, skin: '#b8925e', hair: '#3a2a1a', cloth: '#5a4030', right: 'club', bareArms: true, tusks: true, hunch: 0.12 });
    case 'trol':
      return H({ height: 1, width: 1.05, skin: '#5f7d4a', hair: '#2a3a22', cloth: '#3a2a1a', bareArms: true, armScale: 1.45, right: 'claws', left: 'claws', hunch: 0.35, bigNose: true, ears: 'pointed' });
    case 'minotauro':
      return H({ height: 1, width: 1.35, skin: '#6a4028', cloth: '#3a2a1a', snout: 'bull', horns: 'bull', right: 'greataxe', bareArms: true, tail: '#6a4028' });
    case 'esqueleto':
      return H({ height: 1, width: 0.95, skin: BONE, cloth: BONE, bones: true, right: 'sword', left: 'shield', glowEyes: '#7fd3ff' });
    case 'zombi':
      return H({ height: 1, width: 1, skin: '#7f8f6a', hair: '#3a3a30', cloth: '#4a4a3e', armsForward: true, hunch: 0.15 });
    case 'tumulario':
      return H({ height: 1.02, width: 1, skin: '#5a5a62', cloth: '#1c1c22', armor: 'chain', hat: 'helmet', right: 'sword', glowEyes: '#7fd3ff', back: 'cloak' });
    case 'necrofago':
      return H({ height: 0.95, width: 0.9, skin: '#a8a89a', cloth: '#3a3a36', bareArms: true, right: 'claws', left: 'claws', hunch: 0.45, ears: 'pointed' });
    case 'lobo':
      return quadruped({ body: '#7a7570', belly: '#a8a39c', length: 0.85, height: 0.55, head: 'wolf', tail: true });
    case 'lobo-terrible':
      return quadruped({ body: tint ?? '#3e3a38', belly: '#5e5854', length: 0.92, height: 0.62, head: 'wolf', tail: true });
    case 'rata-gigante':
      return quadruped({ body: '#5e4a3a', length: 0.7, height: 0.38, head: 'rat', tail: true });
    case 'oso-pardo':
      return quadruped({ body: tint ?? '#5a3a22', length: 0.9, height: 0.7, head: 'bear' });
    case 'lechuzoso':
      return quadruped({ body: '#6a4a2a', belly: '#a48a5e', length: 0.88, height: 0.75, head: 'owlbear' });
    case 'arana-gigante':
      return spider();
    case 'dragon-rojo-joven':
      return quadruped({ body: '#a3261c', belly: '#e0a050', length: 0.95, height: 0.6, head: 'dragon', tail: true, wings: '#5e1a12', horns: true });
    case 'cubo-gelatinoso':
      return gelatinousCube();
    case 'mimico':
      return mimic();
    default:
      // Criatura personalizada: demonio menor tintado con el color de la ficha
      return H({ height: 0.9, width: 1, skin: shadeHex(color, -0.1), cloth: '#2a1d1a', horns: 'curved', tail: shadeHex(color, -0.1), right: 'claws', left: 'claws', hunch: 0.2, glowEyes: '#ffcf4a' });
  }
}

/** PNJ genérico: aldeano con túnica del color de la ficha. */
export function buildNpc(color: string): THREE.Group {
  return buildHumanoid({ ...raceSpec('humano'), cloth: color, back: 'cloak' });
}

function shadeHex(hex: string, amt: number) {
  const c = new THREE.Color(hex);
  c.lerp(new THREE.Color(amt > 0 ? '#ffffff' : '#000000'), Math.abs(amt));
  return `#${c.getHexString()}`;
}

// ---------- Atrezo ----------

/** Modelo de atrezo normalizado a 1×1 (Board3D lo escala por su tamaño en casillas). */
export function buildProp(id: string): THREE.Group {
  const g = new THREE.Group();
  const wood = mat(WOOD, { rough: 0.85 });
  const dark = mat(DARK_WOOD, { rough: 0.85 });
  const stone = mat('#8d8a84', { rough: 0.95 });
  const darkStone = mat('#5f5b55', { rough: 0.95 });
  const iron = mat('#4a4c50', { metal: 0.6, rough: 0.45 });
  const flame = mat('#ffb347', { emissive: '#ff7a1a' });
  const leg = (x: number, z: number, h: number, r = 0.025) => add(g, cyl(r, r, h, 8), dark, [x, h / 2, z]);
  switch (id) {
    case 'mesa':
      add(g, box(0.92, 0.05, 0.5), wood, [0, 0.4, 0]);
      for (const x of [-0.4, 0.4]) for (const z of [-0.2, 0.2]) leg(x, z, 0.38);
      add(g, cyl(0.03, 0.025, 0.07, 10), mat('#b5b5b5', { metal: 0.6 }), [0.2, 0.46, 0.05]);
      add(g, cyl(0.06, 0.06, 0.01, 14), mat('#d9d0bd'), [-0.18, 0.43, -0.05]);
      break;
    case 'mesa-redonda':
      add(g, cyl(0.38, 0.38, 0.05, 24), wood, [0, 0.42, 0]);
      add(g, cyl(0.05, 0.08, 0.4, 10), dark, [0, 0.2, 0]);
      add(g, cyl(0.2, 0.2, 0.03, 16), dark, [0, 0.015, 0]);
      break;
    case 'silla':
      add(g, box(0.36, 0.04, 0.36), wood, [0, 0.26, 0]);
      for (const x of [-0.15, 0.15]) for (const z of [-0.15, 0.15]) leg(x, z, 0.25, 0.02);
      add(g, box(0.36, 0.34, 0.04), wood, [0, 0.45, -0.16]);
      break;
    case 'taburete':
      add(g, cyl(0.16, 0.16, 0.04, 16), wood, [0, 0.34, 0]);
      for (let i = 0; i < 3; i++) leg(Math.cos((i * Math.PI * 2) / 3) * 0.1, Math.sin((i * Math.PI * 2) / 3) * 0.1, 0.33, 0.018);
      break;
    case 'banco':
      add(g, box(0.92, 0.05, 0.22), wood, [0, 0.24, 0]);
      for (const x of [-0.38, 0.38]) add(g, box(0.05, 0.23, 0.2), dark, [x, 0.115, 0]);
      break;
    case 'barril':
      add(g, cyl(0.3, 0.3, 0.62, 18), wood, [0, 0.31, 0]).scale.set(1, 1, 1);
      add(g, sph(0.34, 18), wood, [0, 0.31, 0]).scale.set(1, 0.95, 1);
      for (const y of [0.1, 0.52]) add(g, new THREE.TorusGeometry(0.31, 0.014, 6, 24), iron, [0, y, 0], [Math.PI / 2, 0, 0]);
      add(g, cyl(0.29, 0.29, 0.02, 18), dark, [0, 0.62, 0]);
      break;
    case 'cama':
      add(g, box(0.5, 0.2, 0.92), wood, [0, 0.1, 0]);
      add(g, box(0.46, 0.08, 0.86), mat('#e9e2d0'), [0, 0.24, 0]);
      add(g, box(0.47, 0.06, 0.55), mat('#8b2e2e'), [0, 0.28, 0.15]);
      add(g, box(0.3, 0.07, 0.16), mat('#f5f0e4'), [0, 0.3, -0.33]);
      add(g, box(0.5, 0.42, 0.05), dark, [0, 0.21, -0.46]);
      break;
    case 'estanteria':
      add(g, box(0.9, 0.95, 0.04), dark, [0, 0.475, -0.18]);
      for (const x of [-0.44, 0.44]) add(g, box(0.04, 0.95, 0.36), wood, [x, 0.475, 0]);
      for (let i = 0; i < 4; i++) {
        add(g, box(0.86, 0.03, 0.34), wood, [0, 0.03 + i * 0.3, 0]);
        if (i < 3)
          for (let b = 0; b < 9; b++)
            add(g, box(0.06, 0.18 + ((b * 7) % 5) * 0.015, 0.24), mat(['#7a1f1f', '#2f4a7a', '#3f5a2e', '#6b4f8a', '#8a6a2a'][(b + i) % 5]), [-0.38 + b * 0.095, 0.15 + i * 0.3, 0.02]);
      }
      break;
    case 'caldero':
      add(g, sph(0.3, 18), iron, [0, 0.3, 0]).scale.set(1, 0.85, 1);
      add(g, new THREE.TorusGeometry(0.26, 0.03, 8, 22), iron, [0, 0.5, 0], [Math.PI / 2, 0, 0]);
      add(g, cyl(0.25, 0.25, 0.02, 18), mat('#5fd36b', { emissive: '#2ea33a' }), [0, 0.47, 0]);
      for (let i = 0; i < 3; i++) leg(Math.cos(i * 2.1) * 0.2, Math.sin(i * 2.1) * 0.2, 0.12, 0.03);
      break;
    case 'yunque':
      add(g, box(0.22, 0.3, 0.22), dark, [0, 0.15, 0]);
      add(g, box(0.3, 0.06, 0.16), iron, [0, 0.33, 0]);
      add(g, box(0.46, 0.08, 0.16), iron, [0.04, 0.4, 0]);
      add(g, cone(0.08, 0.2, 8), iron, [-0.27, 0.4, 0], [0, 0, Math.PI / 2]);
      break;
    case 'vela':
      add(g, cyl(0.03, 0.08, 0.5, 10), mat(GOLD, { metal: 0.7, rough: 0.35 }), [0, 0.25, 0]);
      for (const x of [-0.12, 0, 0.12]) {
        add(g, cyl(0.025, 0.025, 0.15, 8), mat('#f4ecd8'), [x, 0.6, 0]);
        add(g, cone(0.02, 0.05, 6), flame, [x, 0.7, 0]);
      }
      add(g, box(0.3, 0.025, 0.04), mat(GOLD, { metal: 0.7 }), [0, 0.52, 0]);
      break;
    case 'farol':
      add(g, cyl(0.02, 0.02, 0.9, 8), iron, [0, 0.45, 0]);
      add(g, box(0.16, 0.2, 0.16), mat('#ffd58a', { emissive: '#ff9a2a', opacity: 0.85 }), [0, 0.95, 0]);
      add(g, cone(0.13, 0.1, 4), iron, [0, 1.1, 0], [0, Math.PI / 4, 0]);
      break;
    case 'cofre':
      add(g, box(0.56, 0.3, 0.38), wood, [0, 0.15, 0]);
      add(g, cyl(0.19, 0.19, 0.56, 16, ), wood, [0, 0.3, 0], [0, 0, Math.PI / 2]).scale.set(1, 1, 1);
      for (const x of [-0.2, 0.2]) add(g, box(0.04, 0.32, 0.4), iron, [x, 0.17, 0]);
      add(g, box(0.08, 0.1, 0.03), mat(GOLD, { metal: 0.8 }), [0, 0.28, 0.2]);
      break;
    case 'caja':
      add(g, box(0.55, 0.55, 0.55), mat('#9c7348', { rough: 0.9 }), [0, 0.275, 0]);
      for (const y of [0.04, 0.51]) add(g, box(0.57, 0.06, 0.57), dark, [0, y, 0]);
      add(g, box(0.06, 0.6, 0.57), dark, [0, 0.28, 0], [0, 0, 0.8]);
      break;
    case 'columna':
      add(g, box(0.62, 0.12, 0.62), stone, [0, 0.06, 0]);
      add(g, cyl(0.22, 0.24, 1.6, 16), stone, [0, 0.9, 0]);
      add(g, box(0.62, 0.12, 0.62), stone, [0, 1.76, 0]);
      break;
    case 'estatua': {
      add(g, box(0.6, 0.3, 0.6), darkStone, [0, 0.15, 0]);
      const st = buildHumanoid({ height: 1.15, width: 1, skin: '#a8a49a', hair: '#a8a49a', cloth: '#a8a49a', right: 'sword', left: 'shield', armor: 'plate', hat: 'helmet' });
      st.position.y = 0.3;
      st.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.material = stone;
      });
      g.add(st);
      break;
    }
    case 'trono':
      add(g, box(0.6, 0.12, 0.55), darkStone, [0, 0.06, 0]);
      add(g, box(0.5, 0.3, 0.45), stone, [0, 0.27, 0]);
      add(g, box(0.5, 0.9, 0.1), stone, [0, 0.75, -0.2]);
      for (const x of [-0.25, 0.25]) add(g, box(0.08, 0.22, 0.42), stone, [x, 0.52, 0]);
      add(g, box(0.4, 0.05, 0.38), mat('#7a1f1f'), [0, 0.44, 0.02]);
      add(g, cone(0.06, 0.15, 4), mat(GOLD, { metal: 0.8 }), [0, 1.27, -0.2]);
      break;
    case 'altar':
      add(g, box(0.9, 0.45, 0.45), stone, [0, 0.225, 0]);
      add(g, box(0.96, 0.06, 0.5), darkStone, [0, 0.47, 0]);
      add(g, box(0.5, 0.01, 0.52), mat('#7a1f1f'), [0, 0.505, 0]);
      for (const x of [-0.36, 0.36]) {
        add(g, cyl(0.03, 0.03, 0.14, 8), mat('#f4ecd8'), [x, 0.57, 0]);
        add(g, cone(0.022, 0.05, 6), flame, [x, 0.66, 0]);
      }
      break;
    case 'ataud':
      add(g, box(0.45, 0.25, 0.9), dark, [0, 0.125, 0]);
      add(g, box(0.47, 0.06, 0.92), wood, [0, 0.28, 0]);
      add(g, box(0.05, 0.01, 0.3), mat(GOLD, { metal: 0.8 }), [0, 0.315, -0.1]);
      add(g, box(0.18, 0.01, 0.05), mat(GOLD, { metal: 0.8 }), [0, 0.315, -0.15]);
      break;
    case 'lapida':
      add(g, box(0.4, 0.55, 0.12), stone, [0, 0.275, -0.1]);
      add(g, cyl(0.2, 0.2, 0.12, 16, ), stone, [0, 0.55, -0.1], [Math.PI / 2, 0, 0]);
      add(g, box(0.45, 0.06, 0.6), mat('#4a3a2a', { rough: 1 }), [0, 0.03, 0.1]);
      break;
    case 'huesos':
      add(g, sph(0.1, 12), mat(BONE), [0, 0.09, 0]).scale.set(1, 0.9, 1.1);
      for (let i = 0; i < 4; i++) add(g, cyl(0.022, 0.022, 0.4, 6), mat(BONE), [Math.cos(i * 1.7) * 0.18, 0.03, Math.sin(i * 1.7) * 0.18], [Math.PI / 2, i * 0.8, 0]);
      break;
    case 'telarana': {
      const web = mat('#e8e8e8', { opacity: 0.55, rough: 0.2 });
      for (let i = 0; i < 6; i++) add(g, box(0.9, 0.006, 0.006), web, [0, 0.02, 0], [0, (i * Math.PI) / 6, 0]);
      for (let r = 1; r <= 3; r++) add(g, new THREE.TorusGeometry(r * 0.13, 0.004, 4, 6), web, [0, 0.02, 0], [Math.PI / 2, 0, 0]);
      break;
    }
    case 'puerta':
      for (const x of [-0.44, 0.44]) add(g, box(0.12, 1.15, 0.2), stone, [x, 0.575, 0]);
      add(g, box(1, 0.14, 0.2), stone, [0, 1.2, 0]);
      add(g, box(0.76, 1.05, 0.08), wood, [0, 0.525, 0]);
      for (const y of [0.25, 0.8]) add(g, box(0.76, 0.05, 0.1), iron, [0, y, 0]);
      add(g, new THREE.TorusGeometry(0.05, 0.012, 6, 14), iron, [0.25, 0.55, 0.06]);
      break;
    case 'escaleras':
      for (let i = 0; i < 6; i++) add(g, box(0.9, 0.08 + i * 0.08, 0.16), stone, [0, (0.08 + i * 0.08) / 2, 0.4 - i * 0.16]);
      break;
    case 'antorcha':
      add(g, cyl(0.03, 0.02, 0.7, 8), dark, [0, 0.35, 0]);
      add(g, cyl(0.05, 0.04, 0.1, 8), iron, [0, 0.72, 0]);
      add(g, cone(0.07, 0.2, 8), flame, [0, 0.86, 0]);
      add(g, box(0.4, 0.05, 0.4), darkStone, [0, 0.025, 0]);
      break;
    case 'muro':
      for (let r = 0; r < 4; r++)
        for (let c = 0; c < 3; c++) add(g, box(0.31, 0.27, 0.3), r % 2 ? stone : darkStone, [-0.33 + c * 0.33 + (r % 2 ? 0.08 : 0), 0.14 + r * 0.28, 0]);
      break;
    case 'arbol':
      add(g, cyl(0.07, 0.11, 0.7, 10), mat('#5a3d24'), [0, 0.35, 0]);
      add(g, sph(0.38, 14), mat('#4d7a35', { rough: 0.95 }), [0, 0.95, 0]);
      add(g, sph(0.28, 12), mat('#5a8a3d', { rough: 0.95 }), [0.2, 0.82, 0.12]);
      add(g, sph(0.26, 12), mat('#43702e', { rough: 0.95 }), [-0.2, 0.86, -0.1]);
      break;
    case 'pino':
      add(g, cyl(0.05, 0.08, 0.35, 8), mat('#5a3d24'), [0, 0.175, 0]);
      for (let i = 0; i < 3; i++) add(g, cone(0.4 - i * 0.1, 0.5, 10), mat('#2f5a34', { rough: 0.95 }), [0, 0.45 + i * 0.28, 0]);
      break;
    case 'arbusto':
      for (let i = 0; i < 5; i++) add(g, sph(0.18 + (i % 2) * 0.05, 10), mat(i % 2 ? '#4d7a35' : '#3f6a2c', { rough: 0.95 }), [Math.cos(i * 1.3) * 0.16, 0.16, Math.sin(i * 1.3) * 0.16]);
      for (let i = 0; i < 4; i++) add(g, sph(0.03, 6), mat('#b3223a'), [Math.cos(i * 1.9) * 0.22, 0.28, Math.sin(i * 1.9) * 0.22]);
      break;
    case 'roca':
      add(g, new THREE.DodecahedronGeometry(0.34, 0), mat('#7d7870', { rough: 1 }), [0, 0.22, 0]).scale.set(1.2, 0.75, 1);
      add(g, new THREE.DodecahedronGeometry(0.16, 0), mat('#6d6860', { rough: 1 }), [0.28, 0.1, 0.18]);
      break;
    case 'tronco':
      add(g, cyl(0.16, 0.16, 0.95, 12), mat('#5a3d24', { rough: 0.95 }), [0, 0.16, 0], [0, 0, Math.PI / 2]);
      for (const x of [-0.48, 0.48]) add(g, cyl(0.14, 0.14, 0.01, 12), mat('#b08a5a'), [x, 0.16, 0], [0, 0, Math.PI / 2]);
      add(g, sph(0.06, 8), mat('#3f6a2c'), [0.1, 0.32, 0.05]);
      break;
    case 'hoguera':
      for (let i = 0; i < 8; i++) add(g, new THREE.DodecahedronGeometry(0.07, 0), mat('#6d6860', { rough: 1 }), [Math.cos((i / 8) * Math.PI * 2) * 0.3, 0.04, Math.sin((i / 8) * Math.PI * 2) * 0.3]);
      for (let i = 0; i < 4; i++) add(g, cyl(0.035, 0.035, 0.45, 6), mat('#4a2f1a'), [0, 0.06, 0], [Math.PI / 2, (i * Math.PI) / 4, 0]);
      add(g, cone(0.17, 0.42, 8), flame, [0, 0.27, 0]);
      add(g, cone(0.1, 0.28, 8), mat('#ffe27a', { emissive: '#ffd23a' }), [0.05, 0.22, 0.04]);
      break;
    case 'tienda': {
      const t = add(g, new THREE.ConeGeometry(0.62, 0.75, 4), mat('#b8a27a', { rough: 0.95 }), [0, 0.375, 0], [0, Math.PI / 4, 0]);
      t.scale.set(1.1, 1, 0.9);
      add(g, box(0.25, 0.4, 0.02), mat('#3a2a1a'), [0, 0.2, 0.42]);
      break;
    }
    case 'carro':
      add(g, box(0.85, 0.08, 0.5), wood, [0, 0.32, 0]);
      for (const z of [-0.25, 0.25]) add(g, box(0.85, 0.2, 0.04), wood, [0, 0.45, z]);
      add(g, box(0.04, 0.2, 0.5), wood, [-0.42, 0.45, 0]);
      for (const x of [-0.28, 0.28])
        for (const z of [-0.3, 0.3]) {
          add(g, new THREE.TorusGeometry(0.17, 0.025, 6, 18), dark, [x, 0.2, z]);
          add(g, cyl(0.03, 0.03, 0.04, 8), iron, [x, 0.2, z], [Math.PI / 2, 0, 0]);
        }
      add(g, box(0.5, 0.03, 0.04), dark, [0.65, 0.3, 0]);
      add(g, sph(0.13, 8), mat('#c9b07a', { rough: 1 }), [-0.1, 0.5, 0]).scale.set(1.3, 0.8, 1);
      break;
    case 'pozo':
      add(g, cyl(0.38, 0.4, 0.38, 18), stone, [0, 0.19, 0]);
      add(g, cyl(0.3, 0.3, 0.02, 18), mat('#2a4a6a', { rough: 0.1 }), [0, 0.3, 0]);
      for (const x of [-0.34, 0.34]) add(g, box(0.05, 0.75, 0.05), dark, [x, 0.55, 0]);
      add(g, cone(0.5, 0.25, 4), mat('#7a3a2a'), [0, 1.02, 0], [0, Math.PI / 4, 0]).scale.set(1, 1, 0.7);
      add(g, cyl(0.02, 0.02, 0.7, 6), wood, [0, 0.78, 0], [0, 0, Math.PI / 2]);
      break;
    case 'valla':
      for (const x of [-0.4, 0, 0.4]) add(g, box(0.07, 0.55, 0.07), wood, [x, 0.275, 0]);
      for (const y of [0.2, 0.42]) add(g, box(0.95, 0.06, 0.04), wood, [0, y, 0]);
      break;
    case 'seta':
      for (const [x, z, s] of [[0, 0, 1], [0.2, 0.15, 0.7], [-0.18, 0.12, 0.6]] as [number, number, number][]) {
        add(g, cyl(0.04 * s, 0.05 * s, 0.25 * s, 8), mat('#efe6cf'), [x, 0.125 * s, z]);
        add(g, sph(0.14 * s, 12), mat('#b3223a'), [x, 0.25 * s, z]).scale.set(1, 0.6, 1);
      }
      break;
    case 'fuente':
      add(g, cyl(0.47, 0.47, 0.22, 24), stone, [0, 0.11, 0]);
      add(g, cyl(0.42, 0.42, 0.02, 24), mat('#3a6a8a', { rough: 0.05, metal: 0.2 }), [0, 0.2, 0]);
      add(g, cyl(0.07, 0.1, 0.5, 12), stone, [0, 0.4, 0]);
      add(g, cyl(0.18, 0.1, 0.08, 16), stone, [0, 0.66, 0]);
      add(g, sph(0.06, 10), mat('#9fd3f0', { opacity: 0.7 }), [0, 0.76, 0]);
      break;
    default:
      add(g, box(0.5, 0.5, 0.5), wood, [0, 0.25, 0]);
  }
  return g;
}
