// Dados 3D que se lanzan sobre el mapa en las tiradas públicas (con una física sencilla:
// gravedad, rebotes y rozamiento). Al detenerse muestran su valor y el total.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { DiceEvent } from '../../shared/types.ts';

interface Die {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  label: THREE.Sprite;
  settled: number; // ms en reposo
}

interface Throw {
  ev: DiceEvent;
  dice: Die[];
  born: number;
  group: THREE.Group;
  shown: boolean;
}

const LIFETIME = 4600;

// ---------- Geometrías de los dados ----------
function d10Geometry() {
  const top = new THREE.Vector3(0, 1, 0);
  const bottom = new THREE.Vector3(0, -1, 0);
  const ring = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a), i % 2 ? -0.12 : 0.12, Math.sin(a));
  });
  const pts: number[] = [];
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => pts.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  for (let k = 0; k < 5; k++) {
    const r = (i: number) => ring[(i + 10) % 10];
    tri(top, r(2 * k + 2), r(2 * k + 1));
    tri(top, r(2 * k + 1), r(2 * k));
    tri(bottom, r(2 * k + 1), r(2 * k + 2));
    tri(bottom, r(2 * k + 2), r(2 * k + 3));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.computeVertexNormals();
  return g;
}

const geoCache = new Map<number, THREE.BufferGeometry>();
function dieGeometry(sides: number) {
  const key = [4, 6, 8, 10, 12, 20, 100].includes(sides) ? sides : 20;
  let g = geoCache.get(key);
  if (!g) {
    if (key === 4) g = new THREE.TetrahedronGeometry(0.62);
    else if (key === 6) g = new THREE.BoxGeometry(0.72, 0.72, 0.72);
    else if (key === 8) g = new THREE.OctahedronGeometry(0.58);
    else if (key === 10 || key === 100) g = d10Geometry().scale(0.52, 0.52, 0.52);
    else if (key === 12) g = new THREE.DodecahedronGeometry(0.55);
    else g = new THREE.IcosahedronGeometry(0.58);
    geoCache.set(key, g);
  }
  return g;
}

function textSprite(text: string, bg: string, fg: string, scale: number) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  const r = 30;
  ctx.beginPath();
  ctx.roundRect(8, 14, 240, 100, r);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.font = '76px "IM Fell English", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 70);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(scale * 2, scale, 1);
  s.renderOrder = 10;
  return s;
}

export default function DiceOverlay({ events }: { events: DiceEvent[] }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [banner, setBanner] = useState<DiceEvent | null>(null);
  const api = useRef<{ add: (ev: DiceEvent) => void } | null>(null);
  const seen = useRef(new Set<string>());

  useEffect(() => {
    const host = hostRef.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.setClearColor(0x000000, 0);
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(0, 14, 8);
    camera.lookAt(0, 0, 0.6);
    scene.add(new THREE.HemisphereLight('#fff6e0', '#3a2a1e', 1.4));
    const sun = new THREE.DirectionalLight('#ffe8c0', 2.2);
    sun.position.set(-4, 10, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
    scene.add(sun);
    // Suelo invisible que solo recibe sombras
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.35 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    let bounds = { x: 5, z: 3.5 };
    const resize = () => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      // Zona visible del suelo aproximada para que los dados reboten dentro de la vista
      const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.length() * 0.62;
      bounds = { x: halfH * camera.aspect * 0.8, z: halfH * 0.75 };
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    const throws: Throw[] = [];
    api.current = {
      add(ev) {
        const group = new THREE.Group();
        scene.add(group);
        const crit = ev.crit === 'hit' ? '#e3b45a' : ev.crit === 'miss' ? '#c0392b' : null;
        const dice: Die[] = ev.dice.map((d, i) => {
          const color = d.dropped ? '#9a9088' : d.sides === 100 ? '#c9b8e8' : '#f3ead2';
          const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.05, flatShading: true });
          if (crit && d.sides === 20 && !d.dropped) {
            mat.emissive = new THREE.Color(crit);
            mat.emissiveIntensity = 0.35;
          }
          const mesh = new THREE.Mesh(dieGeometry(d.sides), mat);
          mesh.castShadow = true;
          const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 20), new THREE.LineBasicMaterial({ color: '#3a2a1d' }));
          mesh.add(edges);
          // Entran desde un lado, en lo alto, con giro aleatorio
          const side = Math.random() < 0.5 ? -1 : 1;
          mesh.position.set(side * (bounds.x + 1.5), 3 + Math.random() * 1.5, (Math.random() - 0.5) * 2 + i * 0.2);
          mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
          const vel = new THREE.Vector3(-side * (7 + Math.random() * 3), 2 + Math.random() * 2, (Math.random() - 0.5) * 4);
          const spin = new THREE.Vector3(Math.random() * 14 - 7, Math.random() * 14 - 7, Math.random() * 14 - 7);
          const label = textSprite(String(d.value), d.dropped ? 'rgba(60,50,40,0.75)' : 'rgba(28,20,15,0.9)', d.dropped ? '#c9bda8' : '#f6ecd6', 0.55);
          label.visible = false;
          group.add(mesh, label);
          return { mesh, vel, spin, label, settled: 0 };
        });
        throws.push({ ev, dice, born: performance.now(), group, shown: false });
      },
    };

    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      for (let t = throws.length - 1; t >= 0; t--) {
        const th = throws[t];
        const age = now - th.born;
        let allSettled = true;
        for (const d of th.dice) {
          const m = d.mesh;
          const r = 0.4;
          d.vel.y -= 26 * dt; // gravedad
          m.position.addScaledVector(d.vel, dt);
          if (m.position.y < r) {
            m.position.y = r;
            if (d.vel.y < 0) d.vel.y = -d.vel.y * 0.42; // rebote
            d.vel.x *= 0.82;
            d.vel.z *= 0.82;
            d.spin.multiplyScalar(0.8);
          }
          // Paredes invisibles en los bordes de la vista
          if (Math.abs(m.position.x) > bounds.x && Math.sign(m.position.x) === Math.sign(d.vel.x) && age > 400) d.vel.x *= -0.5;
          if (Math.abs(m.position.z) > bounds.z && Math.sign(m.position.z) === Math.sign(d.vel.z)) d.vel.z *= -0.5;
          m.rotation.x += d.spin.x * dt;
          m.rotation.y += d.spin.y * dt;
          m.rotation.z += d.spin.z * dt;
          const moving = d.vel.length() > 0.35 || m.position.y > r + 0.02;
          d.settled = moving ? 0 : d.settled + dt * 1000;
          if (d.settled > 150) {
            d.vel.set(0, 0, 0);
            d.spin.set(0, 0, 0);
          } else allSettled = false;
          d.label.position.set(m.position.x, m.position.y + 0.95, m.position.z);
        }
        if ((allSettled || age > 2300) && !th.shown) {
          th.shown = true;
          for (const d of th.dice) d.label.visible = true;
          setBanner(th.ev);
        }
        // Desvanecer al final
        if (age > LIFETIME - 700) {
          const k = Math.max(0, (LIFETIME - age) / 700);
          th.group.traverse((o) => {
            const mt = (o as THREE.Mesh).material as THREE.Material | undefined;
            if (mt) {
              mt.transparent = true;
              mt.opacity = k;
            }
          });
        }
        if (age > LIFETIME) {
          scene.remove(th.group);
          th.group.traverse((o) => {
            const mt = (o as THREE.Mesh).material as THREE.Material | undefined;
            mt?.dispose();
            if (o instanceof THREE.LineSegments) o.geometry.dispose();
          });
          throws.splice(t, 1);
        }
      }
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
      host.removeChild(renderer.domElement);
      api.current = null;
    };
  }, []);

  // Lanza los dados de cada tirada pública nueva
  useEffect(() => {
    for (const ev of events) {
      if (seen.current.has(ev.id) || !ev.public || !ev.dice.length) continue;
      seen.current.add(ev.id);
      api.current?.add(ev);
    }
  }, [events]);

  // El cartel del total se oculta solo
  useEffect(() => {
    if (!banner) return;
    const t = window.setTimeout(() => setBanner(null), 2600);
    return () => window.clearTimeout(t);
  }, [banner]);

  return (
    <div className="dice-overlay" ref={hostRef} aria-hidden={!banner}>
      {banner && (
        <div className={`dice-banner ${banner.crit ?? ''}`} role="status">
          <span className="db-who">
            {banner.by}
            {banner.label ? ` · ${banner.label}` : ''}
          </span>
          <span className="db-total">{banner.total}</span>
          {banner.crit === 'hit' && <span className="db-crit">¡Crítico!</span>}
          {banner.crit === 'miss' && <span className="db-crit">Pifia</span>}
        </div>
      )}
    </div>
  );
}
