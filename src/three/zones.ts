// Zonas de conjuros que siguen en la mesa 3D: suelo iluminado, contorno y partículas del elemento.
import * as THREE from 'three';
import type { ActiveEffect } from '../../shared/types.ts';
import { ruleOf } from '../../shared/zones.ts';
import { ELEMENT, zoneEdges } from '../lib/fxCenter.ts';
import { prefersReducedMotion } from './dice.ts';

interface Live {
  key: string;
  group: THREE.Group;
  follow: string | null;
  born: number;
  tick: (t: number) => void;
}

let dot: THREE.Texture | null = null;
/** Punto de luz difuso, compartido por todas las partículas. */
export function dotTexture() {
  if (dot) return dot;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.35, 'rgba(255,255,255,0.65)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  dot = new THREE.CanvasTexture(c);
  return dot;
}

export class Zones3D {
  private live = new Map<string, Live>();
  constructor(private parent: THREE.Object3D) {}

  sync(effects: ActiveEffect[] | undefined) {
    const seen = new Set<string>();
    for (const e of effects ?? []) {
      if (!e.zone?.cells.length) continue;
      seen.add(e.id);
      // Las auras se mueven con su ficha: solo se rehacen si cambia la forma
      const key = e.zone.follow && e.caster ? `${e.zone.cells.length}` : e.zone.cells.join(';');
      const old = this.live.get(e.id);
      if (old?.key === key) continue;
      if (old) this.drop(old);
      this.live.set(e.id, this.build(e, key, old?.born ?? performance.now()));
    }
    for (const [id, z] of this.live)
      if (!seen.has(id)) {
        this.drop(z);
        this.live.delete(id);
      }
  }

  private build(e: ActiveEffect, key: string, born: number): Live {
    const z = e.zone!;
    const rule = ruleOf(e);
    const { x: cx, y: cy } = z.at;
    const dark = !!rule?.zone?.dark;
    const still = prefersReducedMotion();
    const color = new THREE.Color(e.color);
    const group = new THREE.Group();
    group.position.set(cx, 0, cy);
    const v: number[] = [];
    for (const [x0, y0] of z.cells) {
      const [x, y] = [x0 - cx, y0 - cy];
      v.push(x, 0.045, y, x, 0.045, y + 1, x + 1, 0.045, y + 1, x, 0.045, y, x + 1, 0.045, y + 1, x + 1, 0.045, y);
    }
    const floor = new THREE.MeshBasicMaterial({ color: dark ? '#0b0812' : color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const ground = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)), floor);
    ground.renderOrder = 7;
    // Contorno como cintas finas: las líneas de WebGL miden siempre un píxel
    const e3: number[] = [];
    for (const [a, b, c, d] of zoneEdges(z.cells)) {
      const w = 0.05;
      const [x1, y1, x2, y2] = b === d ? [a - w, b - w, c + w, d + w] : [a - w, b - w, c + w, d + w];
      e3.push(x1 - cx, 0.07, y1 - cy, x1 - cx, 0.07, y2 - cy, x2 - cx, 0.07, y2 - cy, x1 - cx, 0.07, y1 - cy, x2 - cx, 0.07, y2 - cy, x2 - cx, 0.07, y1 - cy);
    }
    const rim = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const edge = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(e3, 3)), rim);
    edge.renderOrder = 8;
    group.add(ground, edge);

    let dome: THREE.MeshBasicMaterial | null = null;
    if (dark) {
      dome = new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(0.12), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
      const m = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.7, z.r), 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), dome);
      m.scale.y = 0.55;
      m.renderOrder = 10;
      group.add(m);
    }

    // Partículas: espíritus que giran en las auras, brasas, copos o motas en el resto
    const el = ELEMENT[rule?.damageType ?? ''] ?? { color: e.color, rise: 0.5, spread: 0.5 };
    const orbit = !!z.follow;
    const fire = rule?.damageType === 'fuego';
    const tall = fire ? 1.9 : 1.3;
    const n = orbit ? 9 * 7 : fire ? Math.min(260, 20 + z.cells.length * 14) : Math.min(90, 10 + z.cells.length * 2);
    const seeds = Array.from({ length: n }, (_, i) => {
      const [x, y] = z.cells[(i * 7) % z.cells.length];
      return { x: x + ((i * 0.618) % 1) - cx, y: y + ((i * 0.377) % 1) - cy, k: (i * 0.271) % 1, s: 0.75 + ((i * 0.53) % 0.5) };
    });
    const pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    const shade = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    const tint = new THREE.Color(orbit ? e.color : el.color);
    const motes = new THREE.PointsMaterial({ size: orbit ? 0.5 : fire ? 0.75 : 0.34, map: dotTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, toneMapped: false });
    const cloud = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', pos).setAttribute('color', shade), motes);
    cloud.renderOrder = 12;
    cloud.frustumCulled = false;
    if (!dark) group.add(cloud);
    this.parent.add(group);

    const R = Math.max(0.8, z.r - 0.5);
    const place = (t: number) => {
      for (let i = 0; i < n; i++) {
        let glow: number;
        if (orbit) {
          // Nueve espíritus con su estela, a distintas alturas y sentidos
          const w = i % 9;
          const j = Math.floor(i / 9);
          const dir = w % 2 ? 1 : -1;
          const a = (w / 9) * Math.PI * 2 + dir * (t * (0.7 + (w % 3) * 0.15) - j * 0.085);
          const r = R * (0.62 + 0.36 * Math.sin(w * 2.3 + t * 0.5));
          pos.setXYZ(i, Math.cos(a) * r, 0.55 + 0.35 * Math.sin(t * 1.3 + w * 1.7 - j * 0.1), Math.sin(a) * r);
          glow = 1 - j / 7;
        } else {
          const s = seeds[i];
          const k = (s.k * 7 + (t * s.s * Math.abs(el.rise)) / 2.4) % 1;
          pos.setXYZ(i, s.x + Math.sin(t + i) * 0.08, 0.08 + (el.rise < 0 ? 1 - k : k) * tall * (0.55 + s.k * 0.6), s.y + Math.cos(t * 0.8 + i) * 0.08);
          glow = Math.sin(k * Math.PI);
        }
        shade.setXYZ(i, tint.r * glow, tint.g * glow, tint.b * glow);
      }
      pos.needsUpdate = shade.needsUpdate = true;
    };
    place(1.7);
    return {
      key, group, follow: z.follow ? e.caster : null, born,
      tick: (t) => {
        const on = Math.min(1, t * 2);
        const breath = still ? 0.5 : 0.5 + 0.5 * Math.sin(t * 1.6);
        floor.opacity = on * (dark ? 0.5 : 0.13 + 0.07 * breath);
        rim.opacity = on * (0.65 + 0.25 * breath);
        if (dome) dome.opacity = on * 0.5;
        motes.opacity = on * 0.9;
        if (!still && !dark) place(t);
      },
    };
  }

  update(now: number, at: (id: string) => THREE.Vector3 | undefined) {
    for (const z of this.live.values()) {
      const p = z.follow ? at(z.follow) : undefined;
      if (p) z.group.position.set(p.x, 0, p.z);
      z.tick((now - z.born) / 1000);
    }
  }

  private drop(z: Live) {
    this.parent.remove(z.group);
    z.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Points)) return;
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    });
  }

  dispose() {
    for (const z of this.live.values()) this.drop(z);
    this.live.clear();
  }
}
