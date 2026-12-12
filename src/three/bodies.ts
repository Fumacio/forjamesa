// Cuerpos de raza y vestimenta de clase para las miniaturas.
// El cuerpo se arma con primitivas sujetas al esqueleto de los modelos KayKit: sin clase queda en ropa interior;
// con clase, se le ponen encima las piezas del modelo de esa clase y sus accesorios.
import * as THREE from 'three';
import { CLASS_BY_ID, classLevels, norm, raceInfo } from '../../shared/classes.ts';
import type { MiniLook } from '../../shared/miniLook.ts';

export interface RaceLook {
  skin: string;
  scale?: number; // altura (1 = humano)
  width?: number;
  bulk?: number; // corpulencia del torso y los brazos
  eyes?: string;
  glow?: boolean;
  hair?: string;
  hairStyle?: 'corto' | 'largo' | 'cresta' | 'mono' | 'alborotado' | 'rastas';
  beard?: string;
  beardStyle?: 'larga' | 'corta' | 'trenzada';
  stripesGlow?: boolean;
  hornColor?: string;
  ears?: 'punta' | 'chica' | 'gato' | 'ancha' | 'vaca';
  tusks?: boolean;
  horns?: 'curvos' | 'atras' | 'toro' | 'cabra';
  snout?: 'felino' | 'reptil' | 'pico' | 'toro';
  nose?: string;
  tail?: 'gato' | 'diablo' | 'reptil' | 'toro' | 'cabra';
  wings?: boolean;
  shell?: boolean;
  metal?: boolean;
  halo?: boolean;
  belly?: string; // vientre y hocico más claros
  stripes?: string; // rayas o tatuajes
  legs?: string; // piernas de otro color (pelaje)
}

const RACE_LOOK: Record<string, RaceLook> = {
  humano: { skin: '#d9a47c', hair: '#4a2f1b', hairStyle: 'corto' },
  'alto-elfo': { skin: '#f3d6bd', hair: '#ecd98e', hairStyle: 'largo', ears: 'punta', eyes: '#2f6f9f', scale: 1.04, width: 0.92 },
  'elfo-de-los-bosques': { skin: '#c48a5c', hair: '#6b3a1c', hairStyle: 'largo', ears: 'punta', eyes: '#3d7a35', scale: 1.02, width: 0.92 },
  'elfo-oscuro': { skin: '#5a5370', hair: '#f1eef6', hairStyle: 'largo', ears: 'punta', eyes: '#e0455a', glow: true, scale: 1, width: 0.92 },
  elfo: { skin: '#ecc9a8', hair: '#a8743a', hairStyle: 'largo', ears: 'punta', scale: 1.03, width: 0.92 },
  'enano-de-las-colinas': { skin: '#d79b72', hair: '#a3501f', hairStyle: 'corto', beard: '#a3501f', scale: 0.78, width: 1.2, bulk: 1.12 },
  'enano-de-las-montanas': { skin: '#c98a66', hair: '#2f2622', hairStyle: 'cresta', beard: '#2f2622', scale: 0.8, width: 1.24, bulk: 1.18 },
  enano: { skin: '#d39a74', hair: '#7b3f1d', hairStyle: 'corto', beard: '#7b3f1d', scale: 0.79, width: 1.2, bulk: 1.14 },
  mediano: { skin: '#e2b08a', hair: '#8a5326', hairStyle: 'alborotado', ears: 'chica', scale: 0.66 },
  gnomo: { skin: '#e8b592', hair: '#e8e4dc', hairStyle: 'cresta', ears: 'chica', nose: '#dd9c7c', scale: 0.62, eyes: '#2c7c8c' },
  semielfo: { skin: '#e3b792', hair: '#39261a', hairStyle: 'mono', ears: 'chica', scale: 1.01, width: 0.95 },
  semiorco: { skin: '#8da068', hair: '#1f1a16', hairStyle: 'mono', ears: 'chica', tusks: true, scale: 1.06, width: 1.1, bulk: 1.12 },
  orco: { skin: '#6d8f4b', hair: '#1b1713', hairStyle: 'cresta', ears: 'ancha', tusks: true, eyes: '#b3301f', scale: 1.1, width: 1.15, bulk: 1.2 },
  draconido: { skin: '#b4552f', belly: '#e6b877', snout: 'reptil', horns: 'atras', tail: 'reptil', eyes: '#f2c230', glow: true, scale: 1.09, width: 1.08, bulk: 1.1 },
  tiefling: { skin: '#b3423c', hair: '#221725', hairStyle: 'largo', horns: 'curvos', ears: 'punta', tail: 'diablo', eyes: '#f4cf3c', glow: true },
  tabaxi: { skin: '#c98a44', belly: '#f3e1bd', stripes: '#6b3f1b', ears: 'gato', snout: 'felino', tail: 'gato', eyes: '#8fbf2f', scale: 1.02, width: 0.96 },
  goliat: { skin: '#a3a6a4', stripes: '#5f6a72', scale: 1.16, width: 1.14, bulk: 1.2, eyes: '#3c6d8c' },
  aasimar: { skin: '#f0cfae', hair: '#f6f0dc', hairStyle: 'largo', halo: true, eyes: '#f0c84a', glow: true },
  genasi: { skin: '#4f9fc4', hair: '#bfeaf5', hairStyle: 'cresta', stripes: '#a9e4f2', eyes: '#eafcff', glow: true },
  firbolg: { skin: '#8fa3b5', hair: '#b5532a', hairStyle: 'alborotado', beard: '#b5532a', ears: 'vaca', nose: '#d58f8f', scale: 1.15, width: 1.1, bulk: 1.12 },
  kenku: { skin: '#2c2e3b', belly: '#474a5c', snout: 'pico', eyes: '#e8b930', hair: '#1c1d27', hairStyle: 'cresta', scale: 0.9, width: 0.92 },
  kobold: { skin: '#b3623a', belly: '#e0b07a', snout: 'reptil', horns: 'atras', tail: 'reptil', eyes: '#f0d040', scale: 0.62 },
  hobgoblin: { skin: '#c9683c', hair: '#2a1a14', hairStyle: 'mono', ears: 'ancha', tusks: true, nose: '#3f6fae', scale: 1.04, width: 1.05, bulk: 1.08 },
  goblin: { skin: '#8bb04e', ears: 'ancha', nose: '#7a9c42', eyes: '#f0c420', tusks: true, scale: 0.66 },
  osgo: { skin: '#9a6a3c', belly: '#c79a66', ears: 'ancha', nose: '#4a2d1a', tusks: true, hair: '#7a4e28', hairStyle: 'alborotado', scale: 1.13, width: 1.14, bulk: 1.18 },
  'hombre-lagarto': { skin: '#4f8a56', belly: '#cfd89a', snout: 'reptil', tail: 'reptil', eyes: '#f0b020', scale: 1.06, width: 1.05, bulk: 1.06 },
  triton: { skin: '#4b8fae', hair: '#1f6e6a', hairStyle: 'cresta', ears: 'punta', stripes: '#2f6685', eyes: '#d8f5f0' },
  tortuga: { skin: '#7c9a58', belly: '#d9cf98', snout: 'reptil', shell: true, tail: 'reptil', eyes: '#2d2416', scale: 1.02, width: 1.15, bulk: 1.12 },
  aarakocra: { skin: '#c9853b', belly: '#f4ead2', snout: 'pico', wings: true, eyes: '#f2c230', hair: '#f4ead2', hairStyle: 'cresta', scale: 0.98, width: 0.94 },
  cambiante: { skin: '#d9d6d8', hair: '#f4f4f4', hairStyle: 'corto', eyes: '#eef2f6', glow: true },
  forjado: { skin: '#8d8472', metal: true, stripes: '#5b4a33', eyes: '#58d6f2', glow: true, scale: 1.05, width: 1.08, bulk: 1.1 },
  minotauro: { skin: '#7a4c2c', belly: '#b98a5e', snout: 'toro', horns: 'toro', ears: 'vaca', tail: 'toro', hair: '#3c2415', hairStyle: 'alborotado', scale: 1.12, width: 1.15, bulk: 1.22 },
  satiro: { skin: '#d59a6e', legs: '#6d4526', hair: '#6d4526', hairStyle: 'alborotado', horns: 'cabra', ears: 'vaca', tail: 'cabra', beard: '#6d4526' },
};

type V3 = [number, number, number];
type Mat = string | THREE.Material;
const SIDES = [
  [-1, 'r'],
  [1, 'l'],
] as const;

/** Sujeta piezas al esqueleto: las posiciones son las del modelo en reposo (brazos en cruz, 2,2 de alto). */
class Kit {
  readonly bulk: number;
  dye?: string;
  private mats = new Map<string, THREE.MeshStandardMaterial>();
  private root: THREE.Object3D;
  constructor(root: THREE.Object3D, look: RaceLook) {
    this.root = root;
    this.bulk = look.bulk ?? 1;
  }
  mat(color: string, o: { metal?: number; rough?: number; glow?: number } = {}) {
    const key = color + JSON.stringify(o);
    let m = this.mats.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color, metalness: o.metal ?? 0, roughness: o.rough ?? 0.8, side: THREE.DoubleSide });
      if (o.glow) {
        m.emissive.set(color);
        m.emissiveIntensity = o.glow;
      }
      this.mats.set(key, m);
    }
    return m;
  }
  add(bone: string, geo: THREE.BufferGeometry, material: Mat, pos: V3, rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]) {
    const m = new THREE.Mesh(geo, typeof material === 'string' ? this.mat(material) : material);
    m.position.set(...pos);
    m.rotation.set(...rot);
    m.scale.set(...scale);
    m.castShadow = m.receiveShadow = true;
    (this.root.getObjectByName(bone) ?? this.root).attach(m);
    return m;
  }
  ball(bone: string, material: Mat, pos: V3, r: V3, rot: V3 = [0, 0, 0]) {
    return this.add(bone, new THREE.SphereGeometry(1, 20, 14), material, pos, rot, r);
  }
  /** Tramo redondeado entre dos puntos. */
  limb(bone: string, material: Mat, a: V3, b: V3, r1: number, r2: number) {
    const va = new THREE.Vector3(...a);
    const d = new THREE.Vector3(...b).sub(va);
    const len = d.length();
    const mid = va.clone().addScaledVector(d, 0.5);
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    this.add(bone, new THREE.CylinderGeometry(r2, r1, len, 16), material, [mid.x, mid.y, mid.z], [e.x, e.y, e.z]);
    this.ball(bone, material, b, [r2, r2, r2]);
  }
  tube(bone: string, material: Mat, pts: V3[], r: number) {
    this.add(bone, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 24, r, 10), material, [0, 0, 0]);
  }
  ring(material: Mat, y: number, r = 0.035) {
    this.add('head', new THREE.TorusGeometry(0.525, r, 8, 32), material, [0, y, 0], [Math.PI / 2 - 0.2, 0, 0]);
  }
  /** Capucha abierta por delante; `back` la deja caída sobre los hombros. */
  hood(color: string, back = false) {
    if (back) {
      this.add('chest', new THREE.TorusGeometry(0.33, 0.1, 10, 28), color, [0, 1.22, -0.06], [Math.PI / 2 + 0.2, 0, 0]);
      this.ball('chest', color, [0, 1.16, -0.36], [0.3, 0.2, 0.12], [0.3, 0, 0]);
      return;
    }
    const open = 0.95;
    this.add('head', new THREE.SphereGeometry(0.6, 30, 20, Math.PI / 2 + open, Math.PI * 2 - open * 2, 0, Math.PI * 0.82), color, [0, 1.7, -0.03], [-0.12, 0, 0], [1, 1.03, 1]);
    this.add('head', new THREE.ConeGeometry(0.2, 0.36, 14), color, [0, 2.22, -0.28], [-0.95, 0, 0]);
  }
}

// ---------- Vestimenta ----------

interface Outfit {
  model: 'Barbarian' | 'Knight' | 'Mage' | 'Rogue';
  parts: string; // piezas de ropa del modelo: B cuerpo, A brazos, L piernas, H sombrero o yelmo, C capa
  gear: string[];
  dye?: string; // color de la tela (o del metal en las armaduras)
  gloves?: boolean; // el modelo ya trae guantes
  covers?: boolean; // tapa el pelo
  extras?: (k: Kit) => void;
}

const OUTFITS: Record<string, Outfit> = {
  artifice: {
    model: 'Knight', parts: 'BAL', gear: ['Badge_Shield'], dye: '#c98a3c', gloves: true,
    extras: (k) => {
      const brass = k.mat('#c98f2e', { metal: 0.7, rough: 0.35 });
      const glass = k.mat('#7fe3ee', { glow: 0.7 });
      k.ring('#5a3a22', 1.9, 0.04);
      for (const [s] of SIDES) {
        k.add('head', new THREE.CylinderGeometry(0.13, 0.15, 0.1, 18), brass, [s * 0.17, 1.97, 0.46], [Math.PI / 2 - 0.35, 0, 0]);
        k.add('head', new THREE.CylinderGeometry(0.095, 0.095, 0.115, 18), glass, [s * 0.17, 1.975, 0.47], [Math.PI / 2 - 0.35, 0, 0]);
      }
      k.add('chest', new THREE.CylinderGeometry(0.1, 0.12, 0.08, 18), brass, [0, 1.03, 0.33], [Math.PI / 2, 0, 0]);
      k.ball('chest', glass, [0, 1.03, 0.37], [0.07, 0.07, 0.07]);
      // Martillo de forja
      k.add('handr', new THREE.CylinderGeometry(0.03, 0.03, 0.6, 10), '#6b4526', [-0.86, 1.11, 0.2], [Math.PI / 2, 0, 0]);
      k.add('handr', new THREE.BoxGeometry(0.17, 0.32, 0.18), brass, [-0.86, 1.11, 0.5]);
    },
  },
  barbaro: {
    model: 'Barbarian', parts: 'BL', gear: ['2H_Axe'],
    extras: (k) => {
      for (const [s, d] of SIDES) {
        k.ball('head', '#8f2420', [s * 0.3, 1.52, 0.385], [0.09, 0.025, 0.025], [0, s * 0.6, -s * 0.3]);
        k.ball('head', '#8f2420', [s * 0.31, 1.44, 0.345], [0.08, 0.025, 0.025], [0, s * 0.6, -s * 0.3]);
        k.add(`lowerarm${d}`, new THREE.CylinderGeometry(0.115, 0.115, 0.17, 16), '#5a3a22', [s * 0.62, 1.11, 0], [0, 0, Math.PI / 2], [k.bulk, 1, k.bulk]);
      }
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        k.ball('chest', i % 2 ? '#6f4a2c' : '#8a6240', [Math.sin(a) * 0.32 * k.bulk, 1.2, Math.cos(a) * 0.25], [0.13, 0.1, 0.12]);
      }
    },
  },
  bardo: {
    model: 'Rogue', parts: 'BALC', gear: [], dye: '#b3306f', covers: true,
    extras: (k) => {
      k.add('head', new THREE.CylinderGeometry(0.64, 0.64, 0.045, 28), '#7b2f63', [0.03, 2.02, 0], [-0.12, 0, -0.16]);
      k.add('head', new THREE.SphereGeometry(0.42, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), '#7b2f63', [0.03, 2.02, 0], [-0.12, 0, -0.16], [1, 0.75, 1]);
      k.add('head', new THREE.ConeGeometry(0.09, 0.62, 8), '#f3d35b', [0.4, 2.32, -0.14], [-0.5, 0, -0.55], [1, 1, 0.3]);
      // Laúd
      k.ball('handr', k.mat('#b5733a', { rough: 0.4 }), [-0.86, 1.1, 0.17], [0.1, 0.22, 0.22]);
      k.add('handr', new THREE.BoxGeometry(0.05, 0.07, 0.5), '#5d3418', [-0.86, 1.1, 0.55]);
      k.add('handr', new THREE.CylinderGeometry(0.06, 0.06, 0.03, 14), '#2b1a0f', [-0.955, 1.1, 0.19], [0, 0, Math.PI / 2]);
    },
  },
  brujo: {
    model: 'Mage', parts: 'BALC', gear: ['1H_Wand', 'Spellbook_open'], dye: '#5b2d8a', covers: true,
    extras: (k) => {
      k.hood('#3c2354');
      k.ball('chest', k.mat('#a4ff4f', { glow: 0.9 }), [0, 1.05, 0.37], [0.09, 0.12, 0.045]);
    },
  },
  clerigo: {
    model: 'Knight', parts: 'BALC', gear: ['1H_Sword', 'Rectangle_Shield'], dye: '#efe0b4', gloves: true,
    extras: (k) => {
      const gold = k.mat('#e7b93c', { metal: 0.6, rough: 0.3 });
      k.add('chest', new THREE.TorusGeometry(0.11, 0.025, 8, 22), gold, [0, 0.98, 0.39]);
      for (let i = 0; i < 4; i++) k.add('chest', new THREE.BoxGeometry(0.035, 0.36, 0.025), gold, [0, 0.98, 0.38], [0, 0, (i * Math.PI) / 4]);
      k.ring(gold, 1.92);
    },
  },
  druida: {
    model: 'Mage', parts: 'BALC', gear: ['2H_Staff'], dye: '#6b8f3a',
    extras: (k) => {
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * Math.PI * 2;
        k.add('head', new THREE.ConeGeometry(0.1, 0.3, 6), i % 2 ? '#4f8f3a' : '#7fb84a', [Math.sin(a) * 0.5, 2.0, Math.cos(a) * 0.47], [Math.cos(a) * 0.65, 0, -Math.sin(a) * 0.65], [1, 1, 0.35]);
      }
    },
  },
  explorador: {
    model: 'Rogue', parts: 'BALC', gear: ['2H_Crossbow'], dye: '#6f7a3a',
    extras: (k) => {
      k.hood('#4d6433', true);
      k.add('chest', new THREE.CylinderGeometry(0.11, 0.09, 0.55, 14), '#6b4526', [-0.14, 1.02, -0.4], [0, 0, 0.45]);
      for (const x of [-0.05, 0.02, 0.07]) k.add('chest', new THREE.ConeGeometry(0.045, 0.17, 4), '#e8e0cc', [-0.31 + x, 1.36 + x * 0.4, -0.4], [0, 0, 0.45]);
    },
  },
  guerrero: {
    model: 'Knight', parts: 'BAL', gear: ['1H_Sword', 'Round_Shield'], gloves: true, covers: true,
    extras: (k) => {
      // Yelmo abierto: deja ver la cara de la raza
      const steel = k.mat('#aeb6bf', { metal: 0.65, rough: 0.35 });
      k.add('head', new THREE.SphereGeometry(0.545, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), steel, [0, 1.76, -0.02], [-0.16, 0, 0]);
      k.add('head', new THREE.TorusGeometry(0.545, 0.04, 8, 32), k.mat('#7d858f', { metal: 0.65, rough: 0.35 }), [0, 1.76, -0.02], [Math.PI / 2 - 0.16, 0, 0]);
      k.add('head', new THREE.BoxGeometry(0.07, 0.26, 0.04), steel, [0, 1.74, 0.53], [-0.06, 0, 0]);
      for (let i = 0; i < 8; i++) k.ball('head', '#b3261e', [0, 2.34 - Math.abs(i - 2.5) * 0.035 - Math.max(0, i - 4) * 0.05, 0.24 - i * 0.11], [0.055, 0.13, 0.085], [0.3 - i * 0.22, 0, 0]);
    },
  },
  hechicero: {
    model: 'Mage', parts: 'BALC', gear: [], dye: '#c23a2a',
    extras: (k) => {
      const fire = k.mat('#ff9a2e', { glow: 1.2 });
      k.ball('handr', fire, [-0.9, 1.3, 0.06], [0.13, 0.13, 0.13]);
      k.add('handr', new THREE.ConeGeometry(0.1, 0.26, 10), k.mat('#ffd24a', { glow: 1.2 }), [-0.9, 1.45, 0.06]);
      k.ring(k.mat('#e7b93c', { metal: 0.6, rough: 0.3 }), 1.88, 0.03);
      k.add('head', new THREE.OctahedronGeometry(0.08), fire, [0, 1.98, 0.53]);
    },
  },
  mago: { model: 'Mage', parts: 'BALHC', gear: ['2H_Staff'], covers: true },
  monje: {
    model: 'Barbarian', parts: '', gear: [],
    extras: (k) => {
      const cloth = k.dye ?? '#e08a2c';
      const dark = k.dye ? '#' + new THREE.Color(k.dye).multiplyScalar(0.55).getHexString() : '#7a2f1c';
      const wrap = '#efe6cf';
      k.ball('hips', cloth, [0, 0.55, 0], [0.36 * k.bulk, 0.22, 0.29 * k.bulk]);
      for (const [s, d] of SIDES) {
        k.add(`upperleg${d}`, new THREE.CylinderGeometry(0.165, 0.185, 0.3, 18), cloth, [s * 0.17, 0.4, 0]);
        k.add(`lowerleg${d}`, new THREE.CylinderGeometry(0.125, 0.12, 0.13, 16), wrap, [s * 0.17, 0.2, 0]);
        k.add(`lowerarm${d}`, new THREE.CylinderGeometry(0.102, 0.1, 0.26, 16), wrap, [s * 0.62, 1.11, 0], [0, 0, Math.PI / 2], [k.bulk, 1, k.bulk]);
      }
      k.add('spine', new THREE.CylinderGeometry(0.325 * k.bulk, 0.335 * k.bulk, 0.12, 24), dark, [0, 0.69, 0], [0, 0, 0], [1, 1, 0.82]);
      k.add('hips', new THREE.BoxGeometry(0.11, 0.34, 0.03), dark, [0.12, 0.5, 0.31], [0.08, 0, 0.06]);
      // Banda cruzada y cuentas
      k.add('chest', new THREE.TorusGeometry(0.33, 0.07, 10, 30), cloth, [0, 0.96, 0], [Math.PI / 2, -0.75, 0], [k.bulk, 0.8 * k.bulk, 1]);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        k.ball('chest', dark, [Math.sin(a) * 0.27, 1.2 - Math.max(0, Math.cos(a)) * 0.12, Math.cos(a) * 0.27 * k.bulk], [0.042, 0.042, 0.042]);
      }
    },
  },
  paladin: {
    model: 'Knight', parts: 'BALC', gear: ['2H_Sword'], dye: '#e6e6ea', gloves: true,
    extras: (k) => {
      const gold = k.mat('#e7b93c', { metal: 0.6, rough: 0.3 });
      for (const [s, d] of SIDES) {
        k.add(`upperarm${d}`, new THREE.SphereGeometry(0.19, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), gold, [s * 0.32, 1.12, 0], [0, 0, -s * 0.5]);
        for (let i = 0; i < 3; i++) k.add('head', new THREE.ConeGeometry(0.07, 0.42 - i * 0.08, 6), '#f6f1e2', [s * (0.55 + i * 0.03), 1.98 - i * 0.1, -0.06 - i * 0.07], [-0.35, 0, -s * (0.25 + i * 0.22)], [1, 1, 0.4]);
      }
      k.ring(gold, 1.88, 0.045);
      k.add('head', new THREE.OctahedronGeometry(0.08), k.mat('#5fa8ff', { glow: 0.6 }), [0, 1.98, 0.54]);
    },
  },
  picaro: { model: 'Rogue', parts: 'BALC', gear: ['Knife', 'Knife_Offhand'], dye: '#4a505c', covers: true, extras: (k) => k.hood('#2c3038') },
};

export interface HeroSpec {
  look: RaceLook;
  outfit: Outfit | null; // null = sin clase: en ropa interior
  custom?: MiniLook;
}

export function heroSpec(race: string, className: string, custom?: MiniLook): HeroSpec {
  const ri = raceInfo(race);
  // Raza homebrew: el cuerpo de otra raza con sus propios colores
  if (ri?.hb && ri.look) custom = { ...ri.look, ...custom };
  const base = RACE_LOOK[(ri?.hb ? ri.body : ri?.id) ?? 'humano'] ?? RACE_LOOK.humano;
  const cls = classLevels({ className: norm(className), level: 1 })[0]?.name ?? '';
  const o = OUTFITS[custom?.outfit ?? CLASS_BY_ID.get(cls)?.outfit ?? cls] ?? null;
  if (!custom) return { look: base, outfit: o };
  const { skin, hair, hairStyle, beard, beardStyle, eyes, glow, ears, belly, stripes, stripesGlow, horns, scale, width, bulk } = custom;
  const set = { skin, hair, hairStyle, beard, beardStyle, eyes, glow, ears, belly, stripes, stripesGlow, hornColor: horns, scale, width, bulk };
  const look: RaceLook = { ...base };
  for (const [k, v] of Object.entries(set)) if (v !== undefined) (look as unknown as Record<string, unknown>)[k] = v;
  if (hairStyle === 'ninguno') delete look.hair;
  const outfit = o && {
    ...o,
    dye: custom.dye ?? o.dye,
    parts: custom.hat === false ? o.parts.replace('H', '') : o.parts,
    covers: custom.plain || custom.hat === false ? false : o.covers,
    extras: custom.plain ? undefined : o.extras,
    gear: custom.weapon || custom.gauntlets ? [] : o.gear,
  };
  return { look, outfit, custom };
}

// ---------- Construcción ----------

const dyed = new Map<string, THREE.Texture>();

/** Copia de la textura del modelo con la tela principal (verde del pícaro, violeta del mago, acero del caballero) en otro color. */
function dyeTexture(model: Outfit['model'], src: THREE.Texture, color: string): THREE.Texture {
  const key = model + color;
  const old = dyed.get(key);
  if (old) return old;
  const img = src.image as { width: number; height: number } & CanvasImageSource;
  const c = document.createElement('canvas');
  c.width = Math.min(512, img.width);
  c.height = Math.min(512, img.height);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const data = ctx.getImageData(0, 0, c.width, c.height);
  const px = new THREE.Color();
  const hsl = { h: 0, s: 0, l: 0 };
  const to = { h: 0, s: 0, l: 0 };
  new THREE.Color(color).getHSL(to, THREE.SRGBColorSpace);
  const d = data.data;
  for (let i = 0; i < d.length; i += 4) {
    px.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace).getHSL(hsl, THREE.SRGBColorSpace);
    const cloth = model === 'Knight' ? hsl.s < 0.22 : model === 'Mage' ? hsl.h > 0.55 && hsl.h < 0.95 && hsl.s > 0.1 : hsl.h > 0.22 && hsl.h < 0.52 && hsl.s > 0.12;
    if (!cloth) continue;
    const l = model === 'Knight' ? hsl.l * (0.45 + to.l * 0.85) : hsl.l * 0.65 + to.l * 0.35;
    px.setHSL(to.h, to.s, Math.min(0.96, l), THREE.SRGBColorSpace).getRGB(px, THREE.SRGBColorSpace);
    d[i] = px.r * 255;
    d[i + 1] = px.g * 255;
    d[i + 2] = px.b * 255;
  }
  ctx.putImageData(data, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = src.colorSpace;
  tex.flipY = src.flipY;
  tex.wrapS = src.wrapS;
  tex.wrapT = src.wrapT;
  dyed.set(key, tex);
  return tex;
}

const LINEN = '#f1ead8';
const KINDS: [RegExp, string][] = [
  [/_Body$/, 'B'],
  [/_Arm(Left|Right)$/, 'A'],
  [/_Leg(Left|Right)$/, 'L'],
  [/_(Hat|Helmet)$/, 'H'],
  [/_Cape$/, 'C'],
  [/_Head/, 'X'],
];

/** Viste `obj` (modelo KayKit recién clonado, en reposo) según raza y clase. */
export function buildHero(obj: THREE.Object3D, { look, outfit, custom }: HeroSpec) {
  const has = (p: string) => !!outfit?.parts.includes(p);
  obj.updateMatrixWorld(true);

  // 1. Del modelo solo se ven la ropa y el equipo de la clase
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const kind = KINDS.find(([re]) => re.test(o.name))?.[1];
    o.visible = kind ? has(kind) : !!outfit?.gear.includes(o.name);
    const mat = m.material as THREE.MeshStandardMaterial;
    if (!o.visible || !outfit?.dye || !kind || !mat.map) return;
    const c = mat.clone();
    c.map = dyeTexture(outfit.model, mat.map, outfit.dye);
    c.userData = { shared: false };
    m.material = c;
  });

  const k = new Kit(obj, look);
  k.dye = outfit?.dye;
  const b = k.bulk;
  const stripe = look.stripes ? (look.stripesGlow ? k.mat(look.stripes, { glow: 1 }) : look.stripes) : undefined;
  const opts = look.metal ? { metal: 0.55, rough: 0.45 } : { rough: 0.7 };
  const skin = k.mat(look.skin, opts);
  const belly = look.belly ? k.mat(look.belly, opts) : skin;
  const legs = look.legs ? k.mat(look.legs) : skin;

  // 2. Cuerpo
  if (!has('B')) {
    k.ball('chest', skin, [0, 1.02, 0], [0.34 * b, 0.26, 0.24 * b]);
    k.ball('spine', skin, [0, 0.78, 0], [0.3 * b, 0.27, 0.225 * b]);
    if (look.belly) k.ball('spine', belly, [0, 0.86, 0.05 * b], [0.23 * b, 0.3, 0.2 * b]);
    k.limb('chest', skin, [0, 1.15, 0], [0, 1.3, 0], 0.15, 0.14);
    for (const [s] of SIDES) k.ball('chest', belly, [s * 0.14 * b, 1.06, 0.15 * b], [0.15 * b, 0.11, 0.1]);
    k.ball('hips', LINEN, [0, 0.55, 0], [0.315 * b, 0.19, 0.25 * b]);
    k.add('hips', new THREE.CylinderGeometry(0.3 * b, 0.31 * b, 0.06, 26), '#cfc2a0', [0, 0.66, 0], [0, 0, 0], [1, 1, 0.8]);
  }
  for (const [s, d] of SIDES) {
    if (!has('A')) {
      k.ball(`upperarm${d}`, skin, [s * 0.3 * b, 1.11, 0], [0.135 * b, 0.13 * b, 0.13 * b]);
      k.limb(`upperarm${d}`, skin, [s * 0.28, 1.11, 0], [s * 0.46, 1.11, 0], 0.11 * b, 0.092 * b);
      k.limb(`lowerarm${d}`, skin, [s * 0.46, 1.11, 0], [s * 0.74, 1.11, 0], 0.09 * b, 0.078 * b);
      if (look.stripes && !look.metal)
        for (const x of [0.4, 0.55, 0.67]) k.add(x < 0.45 ? `upperarm${d}` : `lowerarm${d}`, new THREE.CylinderGeometry(0.104 * b, 0.104 * b, 0.035, 16), stripe!, [s * x, 1.11, 0], [0, 0, Math.PI / 2]);
    }
    if (!outfit?.gloves) {
      k.ball(`hand${d}`, skin, [s * 0.85, 1.11, 0], [0.135, 0.12, 0.125]);
      k.ball(`hand${d}`, skin, [s * 0.82, 1.12, 0.12], [0.05, 0.05, 0.075]);
    }
    if (!has('L')) {
      k.add(`upperleg${d}`, new THREE.CylinderGeometry(0.15, 0.155, 0.17, 18), LINEN, [s * 0.165, 0.45, 0]);
      k.limb(`upperleg${d}`, legs, [s * 0.17, 0.46, 0], [s * 0.17, 0.29, 0.01], 0.13, 0.115);
      k.limb(`lowerleg${d}`, legs, [s * 0.17, 0.29, 0.01], [s * 0.17, 0.1, 0], 0.11, 0.095);
      k.ball(`foot${d}`, legs, [s * 0.17, 0.075, 0.06], [0.115, 0.08, 0.19]);
    }
  }

  buildHead(k, look, skin, belly, has('H') || !!outfit?.covers);

  // 3. Cola, alas, caparazón
  if (look.tail === 'gato') {
    k.tube('hips', skin, [[0, 0.5, -0.22], [0.05, 0.36, -0.5], [0.25, 0.5, -0.72], [0.3, 0.85, -0.66], [0.2, 1.08, -0.74]], 0.06);
    k.ball('hips', look.stripes ?? skin, [0.19, 1.1, -0.75], [0.08, 0.1, 0.08]);
  } else if (look.tail === 'diablo') {
    k.tube('hips', skin, [[0, 0.5, -0.22], [0, 0.22, -0.5], [0.2, 0.2, -0.75], [0.35, 0.45, -0.78]], 0.042);
    k.add('hips', new THREE.ConeGeometry(0.1, 0.2, 4), skin, [0.4, 0.56, -0.78], [0, 0, -0.45], [1, 1, 0.45]);
  } else if (look.tail === 'reptil') {
    const pts: [V3, number][] = [[[0, 0.5, -0.15], 0.19], [[0, 0.34, -0.4], 0.14], [[0.05, 0.2, -0.62], 0.095], [[0.15, 0.13, -0.82], 0.05], [[0.28, 0.13, -0.98], 0.015]];
    for (let i = 1; i < pts.length; i++) k.limb('hips', skin, pts[i - 1][0], pts[i][0], pts[i - 1][1], pts[i][1]);
  } else if (look.tail === 'toro') {
    k.tube('hips', skin, [[0, 0.55, -0.24], [0, 0.45, -0.42], [0.06, 0.22, -0.46]], 0.035);
    k.ball('hips', look.hair ?? skin, [0.07, 0.17, -0.46], [0.07, 0.11, 0.07]);
  } else if (look.tail === 'cabra') k.ball('hips', legs, [0, 0.6, -0.3], [0.08, 0.08, 0.13], [0.6, 0, 0]);
  if (look.shell) {
    k.ball('chest', '#5d4a2c', [0, 0.88, -0.2], [0.46, 0.46, 0.26]);
    k.ball('chest', '#7d6a3c', [0, 0.9, -0.27], [0.34, 0.34, 0.24]);
  }
  if (look.wings)
    for (const [s] of SIDES)
      for (let i = 0; i < 5; i++) k.ball('chest', i % 2 ? '#a5652a' : '#d9a05a', [s * (0.3 + i * 0.1), 1.02 - i * 0.07, -0.32], [0.085, 0.42 - i * 0.04, 0.03], [0, 0, s * (0.35 + i * 0.13)]);

  outfit?.extras?.(k);
  if (custom) customExtras(k, custom, look);
}

function buildHead(k: Kit, look: RaceLook, skin: THREE.Material, belly: THREE.Material, covered: boolean) {
  const H = 'head';
  const beast = !!look.snout;
  const slit = look.snout === 'felino' || look.snout === 'reptil';
  const stripe = look.stripes ? (look.stripesGlow ? k.mat(look.stripes, { glow: 1 }) : look.stripes) : '#000000';
  const horn = look.hornColor;
  k.ball(H, skin, [0, 1.68, 0], [0.5, 0.49, 0.47]);
  if (!beast) k.ball(H, skin, [0, 1.47, 0.06], [0.37, 0.25, 0.37]); // mandíbula

  for (const [s] of SIDES) {
    // Ojos
    const x = s * (beast ? 0.21 : 0.18);
    const z = beast ? 0.405 : 0.435;
    const tilt: V3 = [0, s * 0.36, 0];
    k.ball(H, look.glow || beast ? '#20160f' : '#fbf7ee', [x, 1.68, z], [0.088, 0.108, 0.04], tilt);
    k.ball(H, look.eyes && (look.glow || beast) ? k.mat(look.eyes, { glow: 0.75 }) : (look.eyes ?? '#3a2312'), [x * 0.99, 1.68, z + 0.022], [0.058, 0.078, 0.03], tilt);
    k.ball(H, '#120c08', [x * 0.98, 1.68, z + 0.042], [slit ? 0.016 : 0.03, 0.05, 0.016], tilt);
    k.ball(H, k.mat('#ffffff', { glow: 0.5 }), [x * 0.98 - 0.02, 1.712, z + 0.054], [0.013, 0.013, 0.008]);
    if (look.hair && !beast) k.ball(H, look.hair, [x, 1.84, z + 0.01], [0.1, 0.022, 0.03], [0, s * 0.36, -s * 0.12]);
    if (look.stripes && !look.metal)
      for (const y of [1.6, 1.71]) k.ball(H, stripe, [s * 0.4, y, 0.295], [0.1, 0.028, 0.03], [0, s * 0.9, s * (y - 1.6) * 3]);

    // Orejas
    if (look.ears === 'punta') k.add(H, new THREE.ConeGeometry(0.09, 0.46, 10), skin, [s * 0.62, 1.79, -0.04], [-0.2, 0, -s], [1, 1, 0.45]);
    else if (look.ears === 'chica') k.add(H, new THREE.ConeGeometry(0.09, 0.24, 10), skin, [s * 0.54, 1.73, -0.04], [-0.2, 0, -s * 0.85], [1, 1, 0.45]);
    else if (look.ears === 'ancha') {
      k.add(H, new THREE.ConeGeometry(0.15, 0.58, 10), skin, [s * 0.68, 1.75, -0.05], [-0.1, 0, -s * 1.28], [1, 1, 0.35]);
      k.add(H, new THREE.ConeGeometry(0.085, 0.42, 10), '#c9806e', [s * 0.66, 1.745, 0], [-0.1, 0, -s * 1.28], [1, 1, 0.3]);
    } else if (look.ears === 'vaca') k.ball(H, skin, [s * 0.6, 1.74, -0.02], [0.18, 0.085, 0.06], [0, 0, -s * 0.2]);
    else if (look.ears === 'gato') {
      k.add(H, new THREE.ConeGeometry(0.21, 0.44, 4), skin, [s * 0.31, 2.2, -0.02], [-0.05, 0, -s * 0.28], [1, 1, 0.5]);
      k.add(H, new THREE.ConeGeometry(0.12, 0.3, 4), '#e3a79a', [s * 0.31, 2.17, 0.06], [-0.05, 0, -s * 0.28], [1, 1, 0.4]);
    } else if (!beast && !look.metal) k.ball(H, skin, [s * 0.5, 1.66, -0.02], [0.05, 0.095, 0.07]);

    // Cuernos
    if (look.horns === 'curvos') k.tube(H, horn ?? '#3a2b2b', [[s * 0.22, 2.05, 0.26], [s * 0.34, 2.32, 0.16], [s * 0.48, 2.36, -0.12], [s * 0.52, 2.2, -0.34]], 0.065);
    else if (look.horns === 'atras') k.add(H, new THREE.ConeGeometry(0.085, 0.52, 10), horn ?? '#efe0bd', [s * 0.29, 2.14, -0.26], [-1.05, 0, -s * 0.3]);
    else if (look.horns === 'toro') {
      k.tube(H, horn ?? '#e9dcbb', [[s * 0.36, 2.0, 0.02], [s * 0.66, 2.05, 0.06], [s * 0.82, 2.3, 0.14]], 0.075);
      k.add(H, new THREE.ConeGeometry(0.075, 0.2, 10), '#4a3a2a', [s * 0.855, 2.4, 0.17], [0.3, 0, -s * 0.3]);
    } else if (look.horns === 'cabra') k.tube(H, '#8a7350', [[s * 0.17, 2.08, 0.22], [s * 0.22, 2.3, 0.14], [s * 0.3, 2.42, -0.06]], 0.05);
    if (look.tusks) k.add(H, new THREE.ConeGeometry(0.032, 0.14, 8), '#fff6dc', [s * 0.11, 1.5, 0.45], [0.1, 0, -s * 0.12]);
  }

  // Cara
  if (look.snout === 'felino') {
    for (const [s] of SIDES) {
      k.ball(H, belly, [s * 0.075, 1.5, 0.45], [0.11, 0.085, 0.1]);
      for (const a of [-0.12, 0.08]) k.add(H, new THREE.CylinderGeometry(0.007, 0.004, 0.36, 5), '#fffaf0', [s * 0.31, 1.5 + a * 0.5, 0.46], [0, s * 0.5, Math.PI / 2 + s * a]);
    }
    k.ball(H, belly, [0, 1.42, 0.38], [0.11, 0.07, 0.1]);
    k.ball(H, '#d9848a', [0, 1.565, 0.535], [0.045, 0.032, 0.03]);
    if (look.stripes) for (const x of [-0.11, 0, 0.11]) k.ball(H, look.stripes, [x, 1.99, 0.35 - Math.abs(x) * 0.2], [0.026, 0.11, 0.03], [-0.75, 0, 0]);
  } else if (look.snout === 'reptil') {
    k.ball(H, skin, [0, 1.56, 0.5], [0.23, 0.12, 0.28]);
    k.ball(H, belly, [0, 1.46, 0.45], [0.2, 0.08, 0.26]);
    for (const [s] of SIDES) {
      k.ball(H, '#20160f', [s * 0.08, 1.62, 0.73], [0.022, 0.018, 0.025]);
      k.ball(H, skin, [s * 0.21, 1.81, 0.38], [0.11, 0.04, 0.08], [0, 0, -s * 0.25]);
      k.add(H, new THREE.ConeGeometry(0.022, 0.07, 6), '#fff8e6', [s * 0.13, 1.48, 0.66], [Math.PI, 0, 0]);
    }
    if (!covered) for (let i = 0; i < 4; i++) k.add(H, new THREE.ConeGeometry(0.06, 0.2 - i * 0.02, 5), belly, [0, 2.18 - i * 0.07 - i * i * 0.025, 0.08 - i * 0.17], [-0.25 - i * 0.35, 0, 0]);
  } else if (look.snout === 'pico') {
    k.add(H, new THREE.ConeGeometry(0.17, 0.5, 14), k.mat('#d9a02e', { rough: 0.4 }), [0, 1.56, 0.64], [Math.PI / 2 + 0.22, 0, 0], [1, 1, 0.75]);
    k.add(H, new THREE.ConeGeometry(0.12, 0.34, 12), k.mat('#b37d1e', { rough: 0.4 }), [0, 1.47, 0.55], [Math.PI / 2 + 0.1, 0, 0], [1, 1, 0.6]);
  } else if (look.snout === 'toro') {
    k.ball(H, belly, [0, 1.5, 0.45], [0.26, 0.19, 0.22]);
    for (const [s] of SIDES) k.ball(H, '#2a1810', [s * 0.1, 1.54, 0.65], [0.035, 0.045, 0.03]);
    k.add(H, new THREE.TorusGeometry(0.07, 0.016, 8, 20), k.mat('#e7b93c', { metal: 0.7, rough: 0.3 }), [0, 1.43, 0.67]);
  } else {
    k.ball(H, look.nose ?? skin, [0, 1.57, 0.485], look.nose ? [0.1, 0.09, 0.1] : [0.05, 0.05, 0.06]);
    k.ball(H, look.metal ? '#2a2118' : '#8c4a3c', [0, 1.43, 0.425], [0.085, 0.018, 0.02]);
  }
  if (look.metal) {
    const plate = k.mat(look.stripes ?? '#5b4a33', { metal: 0.5 });
    k.add(H, new THREE.BoxGeometry(0.12, 0.3, 0.1), plate, [0, 1.97, 0.36], [-0.75, 0, 0]);
    for (const [s] of SIDES) k.add(H, new THREE.CylinderGeometry(0.13, 0.13, 0.09, 8), plate, [s * 0.49, 1.68, 0], [0, 0, Math.PI / 2]);
  }

  // Pelo y barba
  const hair = look.hair;
  if (hair && !covered) {
    if (look.hairStyle === 'cresta') {
      for (let i = 0; i < 7; i++) k.ball(H, hair, [0, 2.1 + Math.sin(i * 0.5) * 0.07 - Math.max(0, i - 3) * 0.1, 0.3 - i * 0.13], [0.075, 0.17, 0.13], [0.4 - i * 0.28, 0, 0]);
    } else {
      k.add(H, new THREE.SphereGeometry(0.53, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), hair, [0, 1.7, -0.025], [-0.42, 0, 0], [1, 1, 0.97]);
      for (const x of [-0.24, -0.08, 0.1, 0.26]) k.ball(H, hair, [x, 2.0 - Math.abs(x) * 0.25, 0.36 - Math.abs(x) * 0.25], [0.13, 0.1, 0.1], [0.5, 0, x]);
    }
    if (look.hairStyle === 'mono') k.ball(H, hair, [0, 2.2, -0.2], [0.17, 0.17, 0.17]);
    if (look.hairStyle === 'rastas')
      for (let i = 0; i < 22; i++) {
        const a = Math.PI * 0.28 + (i / 21) * Math.PI * 1.44;
        const len = 0.6 + (i % 3) * 0.12;
        const r = 0.5;
        k.add(H, new THREE.CylinderGeometry(0.038, 0.03, len, 7), hair, [Math.sin(a) * r, 1.78 - len / 2, Math.cos(a) * r * 0.95], [Math.cos(a) * 0.18, 0, -Math.sin(a) * 0.18]);
        if (i % 4 === 0) k.add(H, new THREE.CylinderGeometry(0.046, 0.046, 0.06, 8), k.mat('#c9a03a', { metal: 0.6, rough: 0.4 }), [Math.sin(a) * r * 1.03, 1.78 - len * 0.8, Math.cos(a) * r * 0.98], [Math.cos(a) * 0.18, 0, -Math.sin(a) * 0.18]);
      }
    if (look.hairStyle === 'alborotado') for (let i = 0; i < 9; i++) k.ball(H, hair, [Math.sin(i * 2.4) * 0.36, 2.06 - (i % 3) * 0.08, Math.cos(i * 2.4) * 0.3 - 0.1], [0.15, 0.13, 0.15]);
  }
  if (hair && look.hairStyle === 'largo') {
    k.ball(H, hair, [0, 1.5, -0.24], [0.46, 0.48, 0.28]);
    for (const [s] of SIDES) k.ball(H, hair, [s * 0.43, 1.52, 0.04], [0.1, 0.32, 0.15]);
  }
  if (look.beard && look.beardStyle === 'corta') {
    k.ball(H, look.beard, [0, 1.45, 0.075], [0.378, 0.238, 0.372]);
    k.ball(H, '#5a3028', [0, 1.43, 0.448], [0.08, 0.016, 0.02]);
    for (const [s] of SIDES) k.ball(H, look.beard, [s * 0.08, 1.49, 0.455], [0.09, 0.03, 0.04], [0, 0, -s * 0.25]);
  } else if (look.beard) {
    if (look.beardStyle === 'trenzada') {
      const gold = k.mat('#d9a83a', { metal: 0.6, rough: 0.35 });
      for (const x of [-0.16, 0, 0.16]) {
        const len = x ? 0.55 : 0.75;
        k.add(H, new THREE.CylinderGeometry(0.07, 0.045, len, 10), look.beard, [x, 1.15 - len / 2 + 0.1, 0.38], [0.12, 0, 0]);
        k.add(H, new THREE.CylinderGeometry(0.06, 0.06, 0.07, 12), gold, [x, 1.15 - len + 0.18, 0.36], [0.12, 0, 0]);
      }
    }
    k.ball(H, look.beard, [0, 1.3, 0.3], [0.34, 0.26, 0.2]);
    k.add(H, new THREE.ConeGeometry(0.22, 0.4, 14), look.beard, [0, 1.06, 0.32], [Math.PI, 0, 0], [1, 1, 0.7]);
    for (const [s] of SIDES) k.ball(H, look.beard, [s * 0.1, 1.49, 0.46], [0.12, 0.045, 0.06], [0, 0, -s * 0.3]);
  }
  if (look.halo) k.add(H, new THREE.TorusGeometry(0.34, 0.025, 8, 36), k.mat('#ffe08a', { glow: 1.1 }), [0, 2.42, 0], [Math.PI / 2, 0, 0]);
}

// ---------- Accesorios propios de cada personaje ----------

/** Lo que lleva encima un personaje según su retrato: anteojos, bufanda, abrigo, arma, magia en la mano… */
function customExtras(k: Kit, c: MiniLook, look: RaceLook) {
  const b = k.bulk;
  const metal = (color: string) => k.mat(color, { metal: 0.7, rough: 0.35 });
  const brass = metal('#c98f2e');
  const glass = (color = '#7fe3ee') => k.mat(color, { glow: 0.7 });

  if (c.goggles === 'visor') {
    const plate = metal('#6a4c36');
    k.add('head', new THREE.BoxGeometry(0.74, 0.18, 0.16), plate, [0, 1.69, 0.41]);
    k.add('head', new THREE.BoxGeometry(0.6, 0.035, 0.03), k.mat('#ff9a3c', { glow: 0.5 }), [0, 1.69, 0.5]);
    for (const [s] of SIDES) k.add('head', new THREE.BoxGeometry(0.06, 0.2, 0.12), metal('#3a3634'), [s * 0.37, 1.69, 0.36]);
    k.ring('#4a3020', 1.71, 0.035);
  } else if (c.goggles) {
    // Con tercer ojo, las gafas suben a lo alto de la cabeza
    const high = c.goggles === 'frente' && !!c.thirdEye;
    const y = c.goggles === 'ojos' ? 1.69 : high ? 2.05 : 1.97;
    const z = high ? 0.36 : 0.46;
    const tilt = c.goggles === 'ojos' ? 0 : high ? 0.75 : 0.35;
    k.ring('#4a3020', c.goggles === 'ojos' ? 1.71 : high ? 1.97 : 1.9, 0.04);
    for (const [s] of SIDES) {
      k.add('head', new THREE.CylinderGeometry(0.13, 0.15, 0.1, 18), brass, [s * 0.17, y, z], [Math.PI / 2 - tilt, 0, 0]);
      k.add('head', new THREE.CylinderGeometry(0.095, 0.095, 0.115, 18), glass(high ? '#2a2420' : '#e8a95a'), [s * 0.17, y + 0.005, z + 0.01], [Math.PI / 2 - tilt, 0, 0]);
    }
  }

  if (c.coat) {
    // Abrigo largo abierto por delante, con cuello alto
    k.add('hips', new THREE.CylinderGeometry(0.37 * b, 0.55 * b, 0.7, 26, 1, true, 0.35, Math.PI * 2 - 0.7), c.coat, [0, 0.38, 0], [0, Math.PI, 0]);
    k.ball('chest', c.coat, [0, 1.0, -0.04], [0.37 * b, 0.32, 0.27 * b]);
    k.add('chest', new THREE.CylinderGeometry(0.3, 0.36, 0.22, 22, 1, true, 0.6, Math.PI * 2 - 1.2), c.coat, [0, 1.3, -0.02], [0, Math.PI, 0]);
    for (const [s, d] of SIDES) k.limb(`upperarm${d}`, c.coat, [s * 0.28, 1.11, 0], [s * 0.6, 1.11, 0], 0.15 * b, 0.13 * b);
  }
  if (c.scarf) {
    k.add('chest', new THREE.TorusGeometry(0.3, 0.12, 10, 26), c.scarf, [0, 1.27, 0.02], [Math.PI / 2 + 0.1, 0, 0], [b, 1, 1]);
    k.ball('chest', c.scarf, [0.14, 1.1, 0.3], [0.16, 0.24, 0.08], [0, 0, 0.3]);
    k.ball('chest', c.scarf, [0, 1.12, -0.28], [0.36 * b, 0.26, 0.1]);
  }
  if (c.hood) k.hood(c.hood, true);
  if (c.amulet) {
    k.add('chest', new THREE.TorusGeometry(0.22, 0.012, 6, 24), metal(c.amulet), [0, 1.2, 0.2], [1.1, 0, 0]);
    k.add('chest', new THREE.CylinderGeometry(0.07, 0.07, 0.03, 16), metal(c.amulet), [0, 1.02, 0.36], [Math.PI / 2, 0, 0]);
  }
  if (c.earring)
    for (const [s] of SIDES) k.add('head', new THREE.TorusGeometry(0.045, 0.012, 6, 16), metal(c.earring), [s * 0.52, 1.56, 0.02], [0, Math.PI / 2, 0]);
  if (c.spikes)
    for (const [s, d] of SIDES)
      for (let i = 0; i < 4; i++)
        k.add(`upperarm${d}`, new THREE.ConeGeometry(0.055, 0.26 - i * 0.03, 7), c.spikes, [s * (0.3 + i * 0.07), 1.26, -0.04 + (i % 2) * 0.08], [0, 0, -s * (0.25 + i * 0.12)]);
  if (c.feathers)
    for (const [s] of SIDES)
      for (let i = 0; i < 5; i++)
        k.add('chest', new THREE.ConeGeometry(0.11, 0.7 - i * 0.07, 6), c.feathers, [s * (0.36 + i * 0.05), 1.34 - i * 0.05, -0.04 - i * 0.04], [0, 0, -s * (0.75 + i * 0.16)], [1, 1, 0.35]);
  if (look.stripesGlow && look.stripes) {
    // Runas encendidas en el pecho
    const rune = k.mat(look.stripes, { glow: 1.1 });
    for (const [x, y, r] of [[-0.18, 1.1, 0.5], [0.16, 1.02, -0.6], [0.02, 0.86, 0.2], [-0.12, 0.8, -0.4]] as const)
      k.add('chest', new THREE.BoxGeometry(0.03, 0.14, 0.02), rune, [x * b, y, 0.33 * b], [0, 0, r]);
  }

  if (c.thirdEye) {
    k.ball('head', '#f4efe6', [0, 1.87, 0.43], [0.085, 0.06, 0.03], [-0.35, 0, 0]);
    k.ball('head', c.thirdEye, [0, 1.87, 0.448], [0.045, 0.045, 0.02], [-0.35, 0, 0]);
    k.add('head', new THREE.TorusGeometry(0.028, 0.006, 6, 18), '#f4efe6', [0, 1.87, 0.462], [-0.35, 0, 0]);
    k.ball('head', '#0c0806', [0, 1.87, 0.466], [0.012, 0.012, 0.008], [-0.35, 0, 0]);
  }
  if (c.cracks) {
    const glow = k.mat(c.cracks, { glow: 1.2 });
    const lines: [number, number, number, number, number][] = [[-0.24, 1.53, 0.37, 0.17, 0.35], [-0.29, 1.42, 0.31, 0.13, -0.5], [-0.18, 1.39, 0.37, 0.1, 0.9], [0.22, 1.52, 0.38, 0.15, -0.3], [0.08, 1.33, 0.41, 0.1, 0.4], [0.31, 1.6, 0.35, 0.1, 0.8]];
    for (const [x, y, z, l, r] of lines) k.add('head', new THREE.BoxGeometry(0.018, l, 0.02), glow, [x, y, z], [0, x * 1.2, r]);
  }
  if (c.scars) {
    for (const [x, y, z, l, r] of [[0.2, 1.8, 0.4, 0.22, 0.8], [-0.16, 1.55, 0.4, 0.18, -0.9], [0.24, 1.5, 0.38, 0.12, 0.6]] as const)
      k.add('head', new THREE.BoxGeometry(0.022, l, 0.02), c.scars, [x, y, z], [0, x, r]);
    for (const [s, d] of SIDES) {
      k.add(`upperarm${d}`, new THREE.BoxGeometry(0.2, 0.025, 0.02), c.scars, [s * 0.42, 1.14, 0.1 * k.bulk], [0, 0, s * 0.7]);
      k.add(`lowerarm${d}`, new THREE.BoxGeometry(0.16, 0.022, 0.02), c.scars, [s * 0.6, 1.1, 0.085 * k.bulk], [0, 0, -s * 0.6]);
    }
  }
  if (c.wraps) {
    for (const [s, d] of SIDES) {
      for (const [x, w] of [[0.55, 0.112], [0.62, 0.118], [0.69, 0.112]] as const)
        k.add(`lowerarm${d}`, new THREE.CylinderGeometry(w * b, w * b, 0.07, 16), c.wraps, [s * x, 1.11, 0], [0, 0, Math.PI / 2 + s * 0.15]);
      for (const y of [0.13, 0.2, 0.27])
        k.add(`lowerleg${d}`, new THREE.CylinderGeometry(0.128, 0.128, 0.075, 16), c.wraps, [s * 0.17, y, 0.01], [0.12, 0, s * 0.1]);
    }
  }
  if (c.gauntlets) {
    const g = metal(c.gauntlets);
    const vein = c.gauntletGlow ? k.mat(c.gauntletGlow, { glow: 1.3 }) : metal('#8a6a4a');
    for (const [s, d] of SIDES) {
      for (const [x, r] of [[0.5, 0.13], [0.57, 0.142], [0.64, 0.152], [0.71, 0.16]] as const) {
        k.add(`lowerarm${d}`, new THREE.CylinderGeometry(r * b, r * b, 0.075, 18), g, [s * x, 1.11, 0], [0, 0, Math.PI / 2]);
        k.add(`lowerarm${d}`, new THREE.TorusGeometry(r * b, 0.008, 6, 22), vein, [s * (x + 0.038), 1.11, 0], [0, Math.PI / 2, 0]);
      }
      k.ball(`hand${d}`, g, [s * 0.88, 1.11, 0.01], [0.19, 0.18, 0.18]);
      for (const zz of [-0.1, -0.03, 0.04, 0.11]) k.ball(`hand${d}`, g, [s * 0.99, 1.11, zz], [0.06, 0.08, 0.042]);
      k.add(`hand${d}`, new THREE.BoxGeometry(0.24, 0.012, 0.012), vein, [s * 0.88, 1.29, 0.02]);
      k.add(`hand${d}`, new THREE.BoxGeometry(0.012, 0.012, 0.26), vein, [s * 0.9, 1.29, 0.02]);
      k.add(`hand${d}`, new THREE.BoxGeometry(0.2, 0.012, 0.012), vein, [s * 0.86, 1.11, 0.19]);
    }
  }
  if (c.chestplate) {
    const plate = metal(c.chestplate);
    k.ball('chest', plate, [0, 1.06, 0.05], [0.36 * b, 0.27, 0.26 * b]);
    k.add('chest', new THREE.ConeGeometry(0.11, 0.16, 3), metal('#5c6168'), [0, 1.08, 0.31 * b], [Math.PI / 2, 0, Math.PI], [1, 1, 0.3]);
    k.add('chest', new THREE.CylinderGeometry(0.33 * b, 0.33 * b, 0.07, 24), '#4a3020', [0, 0.84, 0.01], [0, 0, 0], [1, 1, 0.82]);
  }
  if (c.cape) {
    // Capa larga por la espalda, con el borde rasgado
    const len = 1.12;
    k.add('chest', new THREE.CylinderGeometry(0.34 * b, 0.6 * b, len, 26, 1, true, Math.PI / 2 - 0.35, Math.PI + 0.7), c.cape, [0, 1.3 - len / 2, -0.03]);
    for (let i = 0; i < 9; i++) {
      const a = Math.PI / 2 - 0.25 + (i / 8) * (Math.PI + 0.5);
      k.add('chest', new THREE.ConeGeometry(0.11, 0.2 + (i % 3) * 0.07, 4), c.cape, [Math.sin(a) * 0.6 * b, 1.3 - len - 0.08 - (i % 3) * 0.03, Math.cos(a) * 0.6 * b - 0.03], [Math.PI, 0, 0], [1, 1, 0.35]);
    }
    k.add('chest', new THREE.TorusGeometry(0.34, 0.09, 10, 26), c.cape, [0, 1.27, -0.02], [Math.PI / 2 + 0.12, 0, 0], [b, 1, 1]);
  }
  if (c.pauldrons) {
    const m = metal(c.pauldrons);
    for (const [s, d] of SIDES) {
      k.add(`upperarm${d}`, new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), m, [s * 0.33 * b, 1.2, 0], [0, 0, -s * 0.3], [0.24 * b, 0.17, 0.24 * b]);
      for (const [dx, dz] of [[0.0, 0.1], [0.08, -0.06], [-0.05, -0.12]] as const)
        k.add(`upperarm${d}`, new THREE.ConeGeometry(0.05, 0.22, 7), m, [s * (0.36 + dx) * b, 1.38, dz], [dz * 2, 0, -s * 0.5]);
    }
  }
  if (c.quiver) {
    k.add('chest', new THREE.CylinderGeometry(0.11, 0.09, 0.62, 14), c.quiver, [0.16, 1.08, -0.42 * b], [0, 0, -0.45]);
    k.add('chest', new THREE.TorusGeometry(0.11, 0.02, 6, 16), '#8a8f96', [0.29, 1.36, -0.42 * b], [Math.PI / 2, 0.45, 0]);
    const fletch = c.arrows ?? '#e8e0cc';
    for (const [x, zz] of [[-0.05, 0.03], [0.02, -0.03], [0.08, 0.02], [0.0, 0.0]] as const)
      k.add('chest', new THREE.ConeGeometry(0.05, 0.2, 4), fletch, [0.33 + x, 1.48 + x * 0.4, -0.42 * b + zz], [0, 0, -0.45], [1, 1, 0.4]);
  }

  // Arma en la mano derecha
  const wc = c.weaponColor ?? '#b9c0c8';
  const blade = c.weaponGlow ? k.mat(wc, { glow: 1 }) : metal(wc);
  const dagger = (hand: 'handr' | 'handl', x: number) => {
    k.add(hand, new THREE.ConeGeometry(0.06, 0.42, 4), blade, [x, 1.11, 0.36], [Math.PI / 2, 0, 0], [1, 1, 0.35]);
    k.add(hand, new THREE.BoxGeometry(0.2, 0.04, 0.04), metal('#6b5a3a'), [x, 1.11, 0.14]);
  };
  const pistol = (hand: 'handr' | 'handl', x: number) => {
    const steel = metal(wc);
    k.add(hand, new THREE.CylinderGeometry(0.035, 0.035, 0.42, 10), steel, [x, 1.2, 0.32], [Math.PI / 2, 0, 0]);
    k.add(hand, new THREE.CylinderGeometry(0.07, 0.07, 0.11, 8), steel, [x, 1.19, 0.12], [Math.PI / 2, 0, 0]);
    k.add(hand, new THREE.TorusGeometry(0.036, 0.01, 6, 12), brass, [x, 1.2, 0.5], [0, 0, 0]);
    k.add(hand, new THREE.BoxGeometry(0.08, 0.22, 0.1), '#5a3a22', [x, 1.06, 0.03], [0.35, 0, 0]);
  };
  switch (c.weapon) {
    case 'pistola':
      pistol('handr', -0.86);
      break;
    case 'pistolas':
      pistol('handr', -0.86);
      pistol('handl', 0.86);
      break;
    case 'arco': {
      // Arco largo a lo largo del brazo (queda de pie al bajar el brazo), curvado hacia delante
      const wood = k.mat(c.weaponColor ?? '#5a3620', { rough: 0.7 });
      const L = 1.75, sag = 0.3, R = (L * L / 4 + sag * sag) / (2 * sag), th = 2 * Math.asin(L / 2 / R);
      const cx = -0.8, apex = 0.14;
      k.add('handr', new THREE.TorusGeometry(R, 0.035, 8, 48, th), wood, [cx, 1.11, apex - R], [Math.PI / 2, 0, Math.PI / 2 - th / 2]);
      k.add('handr', new THREE.CylinderGeometry(0.006, 0.006, L, 4), '#e8e0cc', [cx, 1.11, apex - sag], [0, 0, Math.PI / 2]);
      k.add('handr', new THREE.CylinderGeometry(0.05, 0.05, 0.24, 10), '#2e1d12', [cx, 1.11, apex], [0, 0, Math.PI / 2]);
      for (const t of [-0.45, 0.45]) k.add('handr', new THREE.CylinderGeometry(0.045, 0.045, 0.05, 10), metal('#9aa0a8'), [cx + t, 1.11, apex - 0.075], [0, 0, Math.PI / 2 + t * 0.4]);
      break;
    }
    case 'baston': {
      const wood = k.mat(c.weaponColor ?? '#7a4e2a', { rough: 0.85 });
      // En reposo el brazo está en cruz; con la animación cae, así que el bastón va a lo largo del brazo
      k.add('handr', new THREE.CylinderGeometry(0.05, 0.04, 2.1, 9), wood, [-0.41, 1.11, 0.1], [0, 0, Math.PI / 2]);
      k.add('handr', new THREE.TorusGeometry(0.14, 0.035, 8, 18), wood, [0.72, 1.11, 0.1], [0, 0, Math.PI / 2]);
      k.add('handr', new THREE.OctahedronGeometry(0.085), glass(c.gem ?? '#4f8fff'), [0.72, 1.11, 0.1], [0, 0, Math.PI / 2], [0.8, 1.2, 0.8]);
      break;
    }
    case 'daga':
      dagger('handr', -0.86);
      break;
    case 'dagas':
      dagger('handr', -0.86);
      dagger('handl', 0.86);
      break;
    case 'hacha':
      k.add('handr', new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8), '#5a3a22', [-0.86, 1.2, 0.06]);
      k.add('handr', new THREE.CylinderGeometry(0.28, 0.28, 0.04, 20, 1, false, 0, Math.PI), blade, [-0.86, 1.55, 0.06], [0, 0, Math.PI / 2]);
      break;
    case 'martillo':
      k.add('handr', new THREE.CylinderGeometry(0.03, 0.03, 0.6, 10), '#6b4526', [-0.86, 1.11, 0.2], [Math.PI / 2, 0, 0]);
      k.add('handr', new THREE.BoxGeometry(0.17, 0.32, 0.18), brass, [-0.86, 1.11, 0.5]);
      break;
  }
  if (c.handFx) {
    const fx = k.mat(c.handFx, { glow: 1.3 });
    k.ball('handl', fx, [0.9, 1.3, 0.06], [0.13, 0.13, 0.13]);
    k.add('handl', new THREE.ConeGeometry(0.1, 0.3, 10), fx, [0.9, 1.47, 0.06]);
    k.add('handl', new THREE.ConeGeometry(0.05, 0.18, 8), fx, [0.97, 1.6, 0.04], [0, 0, -0.4]);
  }
}
