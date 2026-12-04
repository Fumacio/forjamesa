// Dados 3D que ruedan encima del mapa 2D en las tiradas públicas. Usan los mismos dados
// numerados y skins que la mesa 3D; al asentarse muestran el valor real hacia arriba.
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { DiceEvent } from '../../shared/types.ts';
import { DiceTable, prefersReducedMotion } from '../three/dice.ts';

interface Props {
  events: DiceEvent[];
  onSettled: (ev: DiceEvent) => void;
}

export default function DiceOverlay({ events, onSettled }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<DiceTable | null>(null);
  const settledRef = useRef(onSettled);
  settledRef.current = onSettled;
  const sizeRef = useRef({ spread: 2.6 });

  useEffect(() => {
    const host = hostRef.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    // Cámara casi cenital: los dados caen sobre el mapa que se ve debajo
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(0, 16, 5.5);
    camera.lookAt(0, 0, 0.4);
    scene.add(new THREE.HemisphereLight('#fff4dc', '#2a1d14', 1.5));
    const sun = new THREE.DirectionalLight('#ffe6bd', 2.6);
    sun.position.set(-5, 12, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.radius = 4;
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9 });
    scene.add(sun);
    const rim = new THREE.DirectionalLight('#9fc3ff', 0.6);
    rim.position.set(6, 5, -6);
    scene.add(rim);
    // Suelo invisible que solo recibe la sombra de los dados
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.42 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const resize = () => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      // Zona de caída dentro de lo que se ve (la vista es más estrecha en pantallas altas)
      sizeRef.current.spread = Math.min(2.8, 2.2 * Math.min(1.4, camera.aspect));
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    const table = new DiceTable(scene, (ev) => settledRef.current(ev));
    tableRef.current = table;

    let raf = 0;
    let last = performance.now();
    let wasBusy = false;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = (now - last) / 1000;
      last = now;
      table.update(dt, now);
      // Sin dados no hace falta dibujar: un último cuadro vacío y se espera
      const busy = table.busy;
      if (busy || wasBusy) renderer.render(scene, camera);
      wasBusy = busy;
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      table.dispose();
      tableRef.current = null;
      floor.geometry.dispose();
      (floor.material as THREE.Material).dispose();
      renderer.dispose();
      host.removeChild(renderer.domElement);
    };
  }, []);

  useEffect(() => {
    tableRef.current?.sync(events, () => ({
      center: new THREE.Vector3(0, 0, 0.4),
      size: 1.05,
      spread: sizeRef.current.spread,
      fromAzimuth: Math.random() < 0.5 ? 0.15 : Math.PI - 0.15, // entran por un costado
      viewDir: new THREE.Vector3(0, -16, -5.1).normalize(),
      reduced: prefersReducedMotion(),
    }));
  }, [events]);

  return <div className="dice-overlay" ref={hostRef} aria-hidden />;
}
