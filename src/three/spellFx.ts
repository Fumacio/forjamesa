// Efectos de conjuros en la mesa 3D: proyectiles, ondas expansivas y auras.
import * as THREE from 'three';
import type { SpellFx } from '../../shared/types.ts';
import { fxCenter } from '../lib/fxCenter.ts';
import { prefersReducedMotion } from './dice.ts';

interface Part {
  mesh: THREE.Mesh;
  start: number; // ms desde el lanzamiento
  length: number;
  step: (mesh: THREE.Mesh, k: number) => void; // k de 0 a 1
}

const easeOut = (k: number) => 1 - Math.pow(1 - k, 3);

export class SpellEffects3D {
  private seen = new Set<string>();
  private live: { born: number; parts: Part[] }[] = [];
  constructor(private parent: THREE.Object3D) {}

  sync(list: (SpellFx & { id: string })[]) {
    for (const f of list) {
      if (this.seen.has(f.id)) continue;
      this.seen.add(f.id);
      this.spawn(f);
    }
  }

  private spawn(f: SpellFx) {
    const parts: Part[] = [];
    const still = prefersReducedMotion();
    const add = (geometry: THREE.BufferGeometry, start: number, length: number, step: Part['step']) => {
      const mesh = new THREE.Mesh(
        geometry,
        new THREE.MeshBasicMaterial({ color: f.color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }),
      );
      mesh.renderOrder = 12;
      mesh.visible = false;
      this.parent.add(mesh);
      parts.push({ mesh, start, length, step });
    };
    const fade = (m: THREE.Mesh, v: number) => ((m.material as THREE.MeshBasicMaterial).opacity = v);

    const bolt = f.kind === 'proyectil' && !!f.from && !still;
    const hit = bolt ? 480 : 0;
    if (bolt)
      f.to.forEach((t, i) => {
        const a = new THREE.Vector3(f.from!.x, 0.9 * f.from!.size, f.from!.y);
        const b = new THREE.Vector3(t.x, 0.7 * t.size, t.y);
        // Bola con estela: cada copia sigue a la anterior con un pequeño retraso
        for (let j = 0; j < 5; j++)
          add(new THREE.SphereGeometry(0.2 - j * 0.03, 14, 10), i * 90 + j * 28, hit, (m, k) => {
            m.position.lerpVectors(a, b, k);
            m.position.y += Math.sin(k * Math.PI) * 0.5;
            fade(m, 0.95 - j * 0.17);
          });
      });
    if (f.kind === 'onda') {
      const c = fxCenter(f);
      const r = Math.max(1, f.radius);
      for (const [start, height] of [[0, 0.5], [160, 0.3]])
        add(new THREE.SphereGeometry(1, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), start, 900, (m, k) => {
          const e = still ? 1 : easeOut(k);
          m.position.set(c.x, 0.03, c.y);
          m.scale.set(r * e + 0.01, r * height * e + 0.01, r * e + 0.01);
          fade(m, 0.5 * (1 - k));
        });
    }
    if (f.cells?.length) {
      // Casillas del área
      const v: number[] = [];
      for (const [x, y] of f.cells) v.push(x, 0.06, y, x, 0.06, y + 1, x + 1, 0.06, y + 1, x, 0.06, y, x + 1, 0.06, y + 1, x + 1, 0.06, y);
      add(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)), hit, 1400, (m, k) => fade(m, 0.45 * Math.sin(Math.PI * Math.min(1, k * 1.3))));
    }
    for (const t of f.to) {
      // Columna de luz y anillo sobre cada objetivo
      add(new THREE.CylinderGeometry(0.46 * t.size, 0.52 * t.size, 1.5 * t.size, 28, 1, true), hit + 60, f.kind === 'aura' ? 1600 : 800, (m, k) => {
        m.position.set(t.x, 0.75 * t.size, t.y);
        if (!still) m.scale.y = 0.4 + 0.6 * easeOut(k);
        fade(m, 0.5 * Math.sin(Math.PI * Math.min(1, k * 0.85 + 0.15)));
      });
      add(new THREE.RingGeometry(0.42, 0.56, 40), hit, 900, (m, k) => {
        m.rotation.x = -Math.PI / 2;
        m.position.set(t.x, 0.14, t.y);
        m.scale.setScalar(t.size * (still ? 1.2 : 0.8 + 0.9 * easeOut(k)));
        fade(m, 0.9 * (1 - k));
      });
    }
    this.live.push({ born: performance.now(), parts });
  }

  update(now: number) {
    for (const fx of this.live) {
      fx.parts = fx.parts.filter((p) => {
        const k = (now - fx.born - p.start) / p.length;
        if (k >= 1) {
          this.drop(p);
          return false;
        }
        p.mesh.visible = k >= 0;
        if (k >= 0) p.step(p.mesh, k);
        return true;
      });
    }
    this.live = this.live.filter((fx) => fx.parts.length);
  }

  private drop(p: Part) {
    this.parent.remove(p.mesh);
    p.mesh.geometry.dispose();
    (p.mesh.material as THREE.Material).dispose();
  }

  dispose() {
    for (const fx of this.live) fx.parts.forEach((p) => this.drop(p));
    this.live = [];
  }
}
