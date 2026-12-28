// Fichas del tablero 3D: medallones, miniaturas y su limpieza.
import { drawnFigure } from './drawnMini.ts';
import * as THREE from 'three';
import type { Character, Token } from '../../shared/types.ts';
import { buildCharacter, buildMonster, buildNpc, buildProp } from './models.ts';
import { propModel } from './gltfProps.ts';
import { characterFigure, customMonsterFigure, figureModel, monsterFigure, NPC_FIGURE } from './gltfCharacters.ts';
import { PROP_BY_ID } from '../../shared/props.ts';
import { hasLook, lookOf } from '../../shared/monsterLook.ts';
import { CLASS_BY_ID, classLevels, raceInfo } from '../../shared/classes.ts';

// ---------- Medallones (texturas de las fichas) ----------

export const imgCache = new Map<string, Promise<HTMLImageElement>>();
/** Retratos que WebGL no puede usar (p. ej. enlaces a webs sin CORS): esas fichas llevan miniatura. */
export const brokenPortraits = new Set<string>();
export function loadImage(src: string) {
  let p = imgCache.get(src);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
    imgCache.set(src, p);
  }
  return p;
}

export interface MedallionSpec {
  color: string;
  icon: string;
  imageUrl: string;
  number: string;
  down: boolean;
  monster: boolean;
}

export const specKey = (s: MedallionSpec) => JSON.stringify(s);

export function drawMedallion(canvas: HTMLCanvasElement, s: MedallionSpec, done: () => void) {
  const S = canvas.width;
  const ctx = canvas.getContext('2d')!;
  const c = S / 2;
  const r = S * 0.44;
  ctx.clearRect(0, 0, S, S);
  ctx.save();
  // Disco
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  const g = ctx.createRadialGradient(c * 0.7, c * 0.6, r * 0.1, c, c, r);
  g.addColorStop(0, shade(s.color, 0.25));
  g.addColorStop(1, shade(s.color, -0.35));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = S * 0.05;
  ctx.strokeStyle = s.monster ? '#2a1d14' : '#efe2c3';
  ctx.stroke();
  ctx.lineWidth = S * 0.025;
  ctx.strokeStyle = s.color;
  ctx.beginPath();
  ctx.arc(c, c, r + S * 0.035, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const finish = () => {
    if (s.number) {
      ctx.beginPath();
      ctx.arc(S * 0.2, S * 0.2, S * 0.11, 0, Math.PI * 2);
      ctx.fillStyle = '#ebdfc4';
      ctx.fill();
      ctx.lineWidth = S * 0.012;
      ctx.strokeStyle = '#2a1d14';
      ctx.stroke();
      ctx.fillStyle = '#2a2017';
      ctx.font = `${Math.round(S * 0.13)}px "IM Fell English", Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.number, S * 0.2, S * 0.21);
    }
    if (s.down) {
      // Gris y calavera
      const data = ctx.getImageData(0, 0, S, S);
      for (let i = 0; i < data.data.length; i += 4) {
        const v = data.data[i] * 0.3 + data.data[i + 1] * 0.59 + data.data[i + 2] * 0.11;
        data.data[i] = data.data[i + 1] = data.data[i + 2] = v * 0.6;
      }
      ctx.putImageData(data, 0, 0);
      loadImage('/icons/calavera.svg')
        .then((img) => {
          drawTinted(ctx, img, S * 0.25, S * 0.25, S * 0.5, '#efe2c3');
          done();
        })
        .catch(done);
      return;
    }
    done();
  };

  if (s.imageUrl) {
    loadImage(s.imageUrl)
      .then((img) => {
        ctx.save();
        ctx.beginPath();
        ctx.arc(c, c, r - S * 0.02, 0, Math.PI * 2);
        ctx.clip();
        const k = Math.max((2 * r) / img.width, (2 * r) / img.height);
        ctx.drawImage(img, c - (img.width * k) / 2, c - (img.height * k) / 2, img.width * k, img.height * k);
        ctx.restore();
        finish();
      })
      .catch(finish);
  } else {
    loadImage(`/icons/${s.icon}.svg`)
      .then((img) => {
        drawTinted(ctx, img, S * 0.2, S * 0.2, S * 0.6, '#f6ecd6');
        finish();
      })
      .catch(finish);
  }
}

const tintCanvas = document.createElement('canvas');
function drawTinted(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, size: number, color: string) {
  tintCanvas.width = tintCanvas.height = Math.round(size);
  const t = tintCanvas.getContext('2d')!;
  t.clearRect(0, 0, size, size);
  t.drawImage(img, 0, 0, size, size);
  t.globalCompositeOperation = 'source-in';
  t.fillStyle = color;
  t.fillRect(0, 0, size, size);
  t.globalCompositeOperation = 'source-over';
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = size * 0.04;
  ctx.shadowOffsetY = size * 0.02;
  ctx.drawImage(tintCanvas, x, y);
  ctx.restore();
}

function shade(hex: string, amt: number) {
  const c = new THREE.Color(hex);
  if (amt > 0) c.lerp(new THREE.Color('#ffffff'), amt);
  else c.lerp(new THREE.Color('#1c140f'), -amt);
  return `#${c.getHexString()}`;
}

export interface TokenObj {
  group: THREE.Group;
  base: THREE.Mesh;
  post: THREE.Mesh;
  sprite: THREE.Sprite;
  model: THREE.Group | null;
  modelKey: string;
  num: THREE.Sprite | null;
  numText: string;
  hp: THREE.Mesh;
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  key: string;
  size: number;
  target: THREE.Vector3;
}

export function createToken(t: Token, spec: MedallionSpec): TokenObj {
  const s = t.size;
  const group = new THREE.Group();
  group.position.set(t.x + s / 2, 0, t.y + s / 2);

  // Peana
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42 * s, 0.46 * s, 0.12, 40),
    new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.45, metalness: 0.25 }),
  );
  base.position.y = 0.06;
  base.castShadow = true;
  base.receiveShadow = true;
  group.userData.tokenId = t.id;
  base.userData.tokenId = t.id;
  group.add(base);

  // Poste fino que sostiene el medallón
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5 * s, 8), new THREE.MeshStandardMaterial({ color: '#2a1d14' }));
  post.position.y = 0.12 + 0.25 * s;
  post.castShadow = true;
  group.add(post);

  // Medallón (siempre mirando a la cámara)
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
  sprite.scale.set(0.95 * s, 0.95 * s, 1);
  sprite.position.y = 0.12 + 0.5 * s + 0.4 * s;
  sprite.userData.tokenId = t.id;
  group.add(sprite);

  // Barra de PG sobre la peana
  const hp = new THREE.Mesh(new THREE.PlaneGeometry(0.7 * s, 0.07), new THREE.MeshBasicMaterial({ color: '#4f8d64', depthTest: false }));
  hp.rotation.x = -Math.PI / 2;
  hp.position.set(0, 0.13, 0.5 * s);
  hp.renderOrder = 5;
  group.add(hp);

  return { group, base, post, sprite, hp, canvas, texture, key: '', size: s, target: group.position.clone(), model: null, modelKey: '', num: null, numText: '' };
}

/** Qué miniatura le corresponde a una ficha (null = medallión con retrato). */
export function modelFor(t: Token, characters: Character[]): { key: string; build: () => THREE.Group } | null {
  const ch = t.kind === 'pc' ? characters.find((c) => c.id === t.refId) : undefined;
  // Los personajes usan su miniatura salvo que la ficha pida el retrato
  if (t.imageUrl && !brokenPortraits.has(t.imageUrl) && (t.kind !== 'pc' || ch?.mini === false)) return null;
  if (t.prop) {
    const def = PROP_BY_ID.get(t.prop);
    return { key: `prop:${t.prop}`, build: () => (def ? propModel(def) : buildProp(t.prop!)) };
  }
  // Figuras de la librería KayKit; las criaturas sin modelo en la librería usan el procedural
  if (t.kind === 'pc') {
    const race = ch?.race ?? 'humano';
    const cls = ch?.className ?? '';
    const look = ch?.look;
    if (look?.drawing) {
      const url = look.drawing;
      return { key: `draw:${url}`, build: () => drawnFigure(url) };
    }
    const hbr = raceInfo(race);
    return { key: `pc:${race}:${cls}:${look ? JSON.stringify(look) : ''}:${hbr?.hb ? hbr.body + JSON.stringify(hbr.look ?? '') : ''}:${CLASS_BY_ID.get(classLevels({ className: cls, level: 1 })[0]?.name ?? '')?.outfit ?? ''}`, build: () => figureModel(characterFigure(race, cls, look), () => buildCharacter(race, cls, t.color)) };
  }
  if (t.kind === 'monster') {
    const { key: k, color: own } = lookOf(t.refId, t.name);
    if (k === 'mimico') {
      const def = PROP_BY_ID.get('cofre')!;
      return { key: 'mon:mimico', build: () => propModel(def) };
    }
    const fig = monsterFigure(k);
    if (fig) return { key: `mon:${k}`, build: () => figureModel(fig, () => buildMonster(k, t.color)) };
    // Con familia conocida (bestia, dragón, elemental…) hay figura propia aunque sea una criatura creada por el DM
    if (t.refId && !hasLook(t.refId, t.name))
      return { key: `mon:custom:${t.color}`, build: () => figureModel(customMonsterFigure(t.color), () => buildMonster(k, t.color)) };
    return { key: `mon:${k}:${own ?? t.color}`, build: () => buildMonster(k, t.color, own) };
  }
  if (t.kind === 'object') return { key: 'prop:caja', build: () => propModel(PROP_BY_ID.get('caja')!) };
  return { key: 'npc', build: () => figureModel(NPC_FIGURE, () => buildNpc(t.color)) };
}

export function numberSprite(n: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.beginPath();
  ctx.arc(32, 32, 28, 0, Math.PI * 2);
  ctx.fillStyle = '#ebdfc4';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#2a1d14';
  ctx.stroke();
  ctx.fillStyle = '#2a2017';
  ctx.font = '36px "IM Fell English", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(n, 32, 35);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  sp.scale.set(0.26, 0.26, 1);
  sp.renderOrder = 6;
  return sp;
}

/** Libera geometrías y materiales propios (no los compartidos de los modelos). */
export function disposeObject(root: THREE.Object3D) {
  root.traverse((o) => {
    if (typeof o.userData.dispose === 'function') o.userData.dispose();
    const m = o as THREE.Mesh;
    if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose();
    const mats = (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) as THREE.Material[];
    for (const x of mats) if (!x.userData.shared) x.dispose();
  });
}

export function disposeToken(w: { tokenGroup: THREE.Group; tokens: Map<string, TokenObj> }, obj: TokenObj, id: string) {
  w.tokenGroup.remove(obj.group);
  disposeObject(obj.group);
  obj.texture.dispose();
  w.tokens.delete(id);
}
