// Piezas básicas para construir miniaturas con primitivas de three.js.
import * as THREE from 'three';

const matCache = new Map<string, THREE.MeshStandardMaterial>();
export function mat(color: string, opts: { metal?: number; rough?: number; emissive?: string; opacity?: number } = {}) {
  const key = `${color}|${opts.metal ?? 0}|${opts.rough ?? 0.75}|${opts.emissive ?? ''}|${opts.opacity ?? 1}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      metalness: opts.metal ?? 0,
      roughness: opts.rough ?? 0.75,
      emissive: opts.emissive ? new THREE.Color(opts.emissive) : undefined,
      emissiveIntensity: opts.emissive ? 1.2 : 0,
      transparent: (opts.opacity ?? 1) < 1,
      opacity: opts.opacity ?? 1,
      depthWrite: (opts.opacity ?? 1) >= 1,
    });
    m.userData.shared = true; // compartido entre modelos: no se libera al quitar una ficha
    matCache.set(key, m);
  }
  return m;
}

export type V3 = [number, number, number];

export function add(parent: THREE.Object3D, geo: THREE.BufferGeometry, material: THREE.Material, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rt: number, rb: number, h: number, seg = 14) => new THREE.CylinderGeometry(rt, rb, h, seg);
export const sph = (r: number, seg = 16) => new THREE.SphereGeometry(r, seg, Math.max(8, seg - 4));
export const cone = (r: number, h: number, seg = 14) => new THREE.ConeGeometry(r, h, seg);
