// Mini dibujada por el jugador: su dibujo de pie sobre la base, siempre de cara a la cámara.
import * as THREE from 'three';

const textures = new Map<string, Promise<THREE.Texture>>();
const loader = new THREE.TextureLoader();
const eye = new THREE.Vector3();

function texture(url: string) {
  let t = textures.get(url);
  if (!t) {
    t = loader.loadAsync(url).then((tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      return tex;
    });
    // Las vistas previas (data:) no se guardan
    if (!url.startsWith('data:')) textures.set(url, t);
  }
  return t;
}

/** Altura 1 con la base del dibujo en y = 0. `withBase` añade una peana (para la vista previa). */
export function drawnFigure(url: string, withBase = false): THREE.Group {
  const holder = new THREE.Group();
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.translate(0, 0.5, 0);
  const mat = new THREE.MeshStandardMaterial({ alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 });
  const card = new THREE.Mesh(geo, mat);
  card.castShadow = true;
  card.visible = false;
  holder.add(card);
  const lift = withBase ? 0.08 : 0;
  card.position.y = lift;
  if (withBase) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.44, 0.08, 36), new THREE.MeshStandardMaterial({ color: '#3a3530', roughness: 0.7 }));
    base.position.y = 0.04;
    holder.add(base);
  }
  texture(url)
    .then((t) => {
      const img = t.image as { width: number; height: number };
      mat.map = t;
      mat.needsUpdate = true;
      card.scale.x = Math.min(1.6, img.width / img.height);
      card.visible = true;
    })
    .catch(() => {});

  let down = false;
  // Gira hacia la cámara justo antes de pintarse
  card.onBeforeRender = (_r, _s, camera) => {
    if (down || !card.parent) return;
    camera.getWorldPosition(eye);
    card.parent.worldToLocal(eye);
    card.rotation.set(0, Math.atan2(eye.x, eye.z), 0);
    card.updateMatrixWorld();
  };
  holder.userData.setDown = (d: boolean) => {
    down = d;
    // Caído: tumbado boca arriba sobre la base
    card.rotation.set(d ? -Math.PI / 2 : 0, 0, 0);
    card.position.set(0, d ? lift + 0.03 : lift, d ? 0.5 : 0);
  };
  return holder;
}
