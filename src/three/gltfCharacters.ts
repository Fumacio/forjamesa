// Miniaturas de personajes y enemigos con los modelos animados KayKit (Adventurers y Skeletons, CC0).
// Cada figura muestra solo el equipo de su clase, se escala según la raza y los monstruos se tiñen.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

type ModelName = 'Barbarian' | 'Knight' | 'Mage' | 'Rogue' | 'Rogue_Hooded' | 'Skeleton_Mage' | 'Skeleton_Minion' | 'Skeleton_Rogue' | 'Skeleton_Warrior';

export interface FigureSpec {
  model: ModelName;
  gear?: string[]; // piezas de equipo visibles (el resto se oculta)
  scale?: number; // altura relativa (1 = humano)
  width?: number; // anchura relativa
  tint?: string; // tinte multiplicativo (monstruos)
  hideHat?: boolean;
}

const EQUIPMENT = /(Sword|Shield|Axe|Mug|Spellbook|Wand|Staff|Knife|Crossbow|Throwable)/;

const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// ---------- Personajes: clase -> figura y equipo; raza -> proporciones ----------

export function characterFigure(race: string, className: string): FigureSpec {
  const c = strip(className);
  let f: FigureSpec;
  if (c.includes('barbar')) f = { model: 'Barbarian', gear: ['2H_Axe'] };
  else if (c.includes('bardo')) f = { model: 'Rogue', gear: ['Knife'] };
  else if (c.includes('brujo')) f = { model: 'Mage', gear: ['1H_Wand', 'Spellbook'] };
  else if (c.includes('clerig')) f = { model: 'Knight', gear: ['1H_Sword', 'Rectangle_Shield'], hideHat: true };
  else if (c.includes('druid')) f = { model: 'Mage', gear: ['2H_Staff'], hideHat: true };
  else if (c.includes('explorador') || c.includes('ranger')) f = { model: 'Rogue', gear: ['2H_Crossbow'] };
  else if (c.includes('guerrer')) f = { model: 'Knight', gear: ['1H_Sword', 'Round_Shield'] };
  else if (c.includes('hechicer')) f = { model: 'Mage', gear: ['1H_Wand'] };
  else if (c.includes('mago')) f = { model: 'Mage', gear: ['2H_Staff'] };
  else if (c.includes('monje')) f = { model: 'Barbarian', gear: [], hideHat: true };
  else if (c.includes('paladin')) f = { model: 'Knight', gear: ['1H_Sword', 'Badge_Shield'] };
  else if (c.includes('picaro') || c.includes('rogue')) f = { model: 'Rogue_Hooded', gear: ['Knife', 'Knife_Offhand'] };
  else f = { model: 'Rogue', gear: [] };

  const r = strip(race);
  if (r.includes('enan')) Object.assign(f, { scale: 0.8, width: 1.15 });
  else if (r.includes('mediano') || r.includes('halfling')) Object.assign(f, { scale: 0.68 });
  else if (r.includes('gnom')) Object.assign(f, { scale: 0.64 });
  else if (r.includes('semiorc') || r.includes('orc')) Object.assign(f, { scale: 1.06, width: 1.1 });
  else if (r.includes('draco') || r.includes('dragon')) Object.assign(f, { scale: 1.08, width: 1.08 });
  else if (r.includes('elf')) Object.assign(f, { scale: 1.03, width: 0.95 });
  return f;
}

/** PNJ genérico. */
export const NPC_FIGURE: FigureSpec = { model: 'Rogue', gear: [] };

// ---------- Monstruos del bestiario con figura de la librería ----------

const MONSTERS: Record<string, FigureSpec> = {
  esqueleto: { model: 'Skeleton_Warrior' },
  tumulario: { model: 'Skeleton_Warrior', tint: '#7d8aa8', scale: 1.05 },
  necrofago: { model: 'Skeleton_Rogue', tint: '#b5b8a0' },
  zombi: { model: 'Skeleton_Minion', tint: '#9ab58a' },
  sectario: { model: 'Mage', gear: ['Spellbook'], tint: '#c0605a' },
  bandido: { model: 'Rogue_Hooded', gear: ['Knife'] },
  'capitan-bandido': { model: 'Rogue', gear: ['Knife', 'Knife_Offhand'], tint: '#d99a8a' },
  guardia: { model: 'Knight', gear: ['1H_Sword', 'Rectangle_Shield'] },
  hobgoblin: { model: 'Knight', gear: ['1H_Sword', 'Spike_Shield'], tint: '#e0906a' },
  goblin: { model: 'Rogue_Hooded', gear: ['Knife'], scale: 0.66, tint: '#9fd07a' },
  kobold: { model: 'Rogue', gear: ['Knife'], scale: 0.6, tint: '#d9895a' },
  orco: { model: 'Barbarian', gear: ['2H_Axe'], tint: '#8fc070', width: 1.1 },
  bugbear: { model: 'Barbarian', gear: ['1H_Axe', 'Barbarian_Round_Shield'], tint: '#c9935e', scale: 1.1, width: 1.15 },
  gnoll: { model: 'Barbarian', gear: ['1H_Axe'], tint: '#e3c27a', scale: 1.08 },
  ogro: { model: 'Barbarian', gear: ['1H_Axe'], tint: '#d9b48a', width: 1.25 },
  trol: { model: 'Barbarian', gear: [], tint: '#7fa46a', hideHat: true, width: 0.95 },
  minotauro: { model: 'Barbarian', gear: ['2H_Axe'], tint: '#b07a55', width: 1.2 },
};

export function monsterFigure(key: string): FigureSpec | null {
  return MONSTERS[key] ?? null;
}

/** Monstruo personalizado: bárbaro teñido con el color de la ficha. */
export function customMonsterFigure(color: string): FigureSpec {
  return { model: 'Barbarian', gear: ['1H_Axe'], tint: color };
}

// ---------- Carga, clonado y animación ----------

const loader = new GLTFLoader();
const cache = new Map<ModelName, Promise<GLTF>>();
const mixers = new Set<THREE.AnimationMixer>();

function load(name: ModelName) {
  let p = cache.get(name);
  if (!p) {
    p = loader.loadAsync(`/models/characters/${name}.glb`).then((gltf) => {
      gltf.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = true;
        m.receiveShadow = true;
        m.geometry.userData.shared = true;
        for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.userData.shared = true;
      });
      return gltf;
    });
    cache.set(name, p);
  }
  return p;
}

/** Avanza todas las animaciones (llamar una vez por fotograma). */
export function updateFigures(dt: number) {
  for (const m of mixers) m.update(dt);
}

/**
 * Grupo que se rellena con la figura animada cuando carga. Altura normalizada a 1 (humano medio)
 * multiplicada por `spec.scale`. `holder.userData.setDown(bool)` alterna entre de pie y tumbado.
 */
export function figureModel(spec: FigureSpec, onFail: () => THREE.Object3D): THREE.Group {
  const holder = new THREE.Group();
  holder.userData.down = false;
  holder.userData.setDown = (down: boolean) => {
    holder.userData.down = down;
    holder.userData.apply?.(down);
  };
  holder.userData.dispose = () => {
    if (holder.userData.mixer) mixers.delete(holder.userData.mixer);
  };

  load(spec.model)
    .then((gltf) => {
      const obj = cloneSkinned(gltf.scene) as THREE.Object3D;
      // Equipo: solo el de la clase
      obj.traverse((o) => {
        if (EQUIPMENT.test(o.name)) o.visible = !!spec.gear?.includes(o.name);
        if (spec.hideHat && /_(Hat|Helmet)$/.test(o.name)) o.visible = false;
      });
      // Tinte (materiales propios de esta copia)
      if (spec.tint) {
        const tint = new THREE.Color('#ffffff').lerp(new THREE.Color(spec.tint), 0.6);
        obj.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          const mats = (Array.isArray(m.material) ? m.material : [m.material]).map((mt) => {
            const c = (mt as THREE.MeshStandardMaterial).clone();
            c.color.multiply(tint);
            c.userData.shared = false;
            return c;
          });
          m.material = Array.isArray(m.material) ? mats : mats[0];
        });
      }
      // Altura normalizada (sin contar armas)
      const box = new THREE.Box3();
      obj.updateMatrixWorld(true);
      obj.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && o.visible && !EQUIPMENT.test(o.name)) box.expandByObject(m);
      });
      const h = Math.max(0.01, box.max.y - box.min.y);
      const s = (1 / h) * (spec.scale ?? 1);
      obj.scale.set(s * (spec.width ?? 1), s, s * (spec.width ?? 1));
      obj.position.y = -box.min.y * s;
      holder.add(obj);

      const mixer = new THREE.AnimationMixer(obj);
      mixers.add(mixer);
      holder.userData.mixer = mixer;
      const idle = THREE.AnimationClip.findByName(gltf.animations, 'Idle');
      const lie = THREE.AnimationClip.findByName(gltf.animations, 'Lie_Idle');
      const idleAction = idle ? mixer.clipAction(idle) : null;
      const lieAction = lie ? mixer.clipAction(lie) : null;
      idleAction?.setEffectiveTimeScale(0.9 + Math.random() * 0.2);
      holder.userData.apply = (down: boolean) => {
        if (down && lieAction) {
          idleAction?.stop();
          lieAction.reset().play();
        } else {
          lieAction?.stop();
          idleAction?.reset().play();
          if (idleAction) idleAction.time = Math.random() * idle!.duration;
        }
      };
      holder.userData.apply(holder.userData.down);
    })
    .catch(() => holder.add(onFail()));

  return holder;
}
