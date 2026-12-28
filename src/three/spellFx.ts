// Efectos de conjuros en la mesa 3D: proyectiles, ondas expansivas y auras.
import * as THREE from 'three';
import type { SpellFx } from '../../shared/types.ts';
import { ELEMENT, fxCenter, lineEnd } from '../lib/fxCenter.ts';
import { dotTexture } from './zones.ts';
import { prefersReducedMotion } from './dice.ts';

interface Part {
  mesh: THREE.Mesh | THREE.Points;
  start: number; // ms desde el lanzamiento
  length: number;
  step: (mesh: THREE.Mesh | THREE.Points, k: number) => void; // k de 0 a 1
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
    const el = ELEMENT[f.type ?? ''];
    const color = el?.color ?? f.color;
    const physical = /contundente|cortante|perforante/.test(f.type ?? '');
    const add = (geometry: THREE.BufferGeometry, start: number, length: number, step: Part['step']) => {
      const mesh = new THREE.Mesh(
        geometry,
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }),
      );
      mesh.renderOrder = 12;
      mesh.visible = false;
      this.parent.add(mesh);
      parts.push({ mesh, start, length, step });
    };
    const fade = (m: THREE.Mesh | THREE.Points, v: number) => ((m.material as THREE.MeshBasicMaterial).opacity = v);

    const bolt = f.kind === 'proyectil' && !!f.from && !still;
    const hit = bolt ? 480 : 0;
    /** Chispas que saltan del punto de impacto; suben, caen o se abren según el elemento. */
    const burst = (x: number, y: number, size: number, start: number, count = 26) => {
      if (still) return;
      const seeds = Array.from({ length: count }, (_, i) => ({ a: i * 2.399, r: 0.25 + ((i * 0.618) % 1) * 0.75, up: 0.3 + ((i * 0.377) % 1) }));
      const pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
      const mesh = new THREE.Points(
        new THREE.BufferGeometry().setAttribute('position', pos),
        new THREE.PointsMaterial({ color, size: 0.34, map: dotTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
      );
      mesh.renderOrder = 13;
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.parent.add(mesh);
      const spread = (el?.spread ?? 1) * size * 0.8;
      const rise = el?.rise ?? 0.6;
      parts.push({
        mesh, start, length: 850,
        step: (m, k) => {
          const e = easeOut(k);
          seeds.forEach((s, i) => pos.setXYZ(i, x + Math.cos(s.a) * s.r * spread * e, Math.max(0.06, 0.5 * size + s.up * 0.7 * e + rise * k * 0.8 - 0.9 * k * k), y + Math.sin(s.a) * s.r * spread * e));
          pos.needsUpdate = true;
          fade(m, 1 - k * k);
        },
      });
    };

    if (f.kind === 'tajo') {
      // Media luna que barre delante del objetivo
      for (const t of f.to) {
        const turn = f.from ? Math.atan2(t.y - f.from.y, t.x - f.from.x) : 0;
        const arc = 2.3;
        add(new THREE.RingGeometry(0.5 * t.size, 0.78 * t.size, 36, 1, -arc / 2, arc), 0, 340, (m, k) => {
          m.rotation.set(-Math.PI / 2, 0, -turn + (still ? 0 : 1.1 - 2.2 * easeOut(k)) + Math.PI);
          m.position.set(t.x, 0.75 * t.size, t.y);
          fade(m, 0.95 * (1 - k * k));
        });
      }
      this.live.push({ born: performance.now(), parts });
      return;
    }
    const line = still ? null : lineEnd(f);
    if (line || (bolt && f.type === 'relámpago'))
      for (const t of line ? [{ ...line, size: 1 }] : f.to) {
        // Rayo quebrado que parpadea, en vez de una bola
        const a = new THREE.Vector3(f.from!.x, 0.9 * f.from!.size, f.from!.y);
        const b = new THREE.Vector3(t.x, 0.7 * t.size, t.y);
        for (let j = 0; j < 3; j++) {
          const n = Math.max(5, Math.round(a.distanceTo(b) * 1.5));
          const path = new THREE.CurvePath<THREE.Vector3>();
          let last = a;
          for (let i = 1; i <= n; i++) {
            const p = new THREE.Vector3().lerpVectors(a, b, i / n);
            if (i < n) p.add(new THREE.Vector3(Math.sin(i * 12.9 + j * 5), Math.sin(i * 7.2 + j * 3), Math.sin(i * 4.1 + j * 9)).multiplyScalar(0.24));
            path.add(new THREE.LineCurve3(last, p));
            last = p;
          }
          add(new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, n * 8, j ? 0.035 : 0.07, 5), j * 130, 420, (m, k) => fade(m, 1 - k));
        }
      }
    else if (bolt && physical)
      f.to.forEach((t, i) => {
        // Flecha, virote o arma arrojada
        const a = new THREE.Vector3(f.from!.x, 0.9 * f.from!.size, f.from!.y);
        const b = new THREE.Vector3(t.x, 0.7 * t.size, t.y);
        add(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 6), i * 90, hit, (m, k) => {
          m.position.lerpVectors(a, b, k);
          m.position.y += Math.sin(k * Math.PI) * 0.4;
          m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
          fade(m, 1);
        });
      });
    else if (bolt)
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
      const r = Math.max(0.8, f.radius);
      burst(c.x, c.y, Math.max(1, r * 0.8), 60, 40);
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
    for (const t of physical ? [] : f.to) {
      if (f.kind !== 'onda') burst(t.x, t.y, t.size, hit);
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
