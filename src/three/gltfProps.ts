// Carga los modelos glTF de atrezo (packs KayKit, CC0) con caché y los ajusta a la cuadrícula.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { PropDef } from '../../shared/props.ts';
import { buildProp } from './models.ts';

const loader = new GLTFLoader();
const cache = new Map<string, Promise<THREE.Object3D>>();

function load(url: string) {
  let p = cache.get(url);
  if (!p) {
    p = loader.loadAsync(url).then((gltf) => {
      gltf.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = true;
        m.receiveShadow = true;
        // Geometrías y materiales se comparten entre copias: no se liberan al quitar una ficha
        m.geometry.userData.shared = true;
        for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.userData.shared = true;
      });
      return gltf.scene;
    });
    cache.set(url, p);
  }
  return p;
}

/**
 * Devuelve un grupo que se rellena con el modelo cuando termina de cargar
 * (con el modelo procedural de reserva si falla). Queda centrado, apoyado en y = 0
 * y con su lado mayor ocupando `fit` casillas.
 */
export function propModel(def: PropDef): THREE.Group {
  const holder = new THREE.Group();
  if (!def.model) {
    holder.add(buildProp(def.id));
    return holder;
  }
  load(`/models/${def.model}`)
    .then((src) => {
      const obj = src.clone(true);
      const size = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3());
      obj.scale.setScalar((def.fit ?? def.size) / Math.max(size.x, size.z, 1e-3));
      const box = new THREE.Box3().setFromObject(obj);
      const c = box.getCenter(new THREE.Vector3());
      obj.position.set(-c.x, -box.min.y, -c.z);
      holder.add(obj);
    })
    .catch(() => {
      const fallback = buildProp(def.id);
      fallback.scale.setScalar(def.size);
      holder.add(fallback);
    });
  return holder;
}
