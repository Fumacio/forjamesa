import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { prefersReducedMotion } from '../three/dice.ts';
import { characterFigure, figureModel } from '../three/gltfCharacters.ts';
import { drawnFigure } from '../three/drawnMini.ts';
import type { MiniLook } from '../../shared/miniLook.ts';

/** Miniatura 3D de la raza con la ropa de su clase. Se arrastra para girarla. */
export default function MiniPreview({ race, className, look, big }: { race: string; className: string; look?: MiniLook; big?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const figure = useRef<THREE.Group | null>(null);
  const scene = useRef<THREE.Scene | null>(null);
  const turn = useRef(0.35);

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return; // sin WebGL
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.setSize(el.clientWidth, el.clientHeight);
    el.appendChild(renderer.domElement);
    const s = new THREE.Scene();
    scene.current = s;
    s.add(new THREE.HemisphereLight('#fff6e6', '#5a4636', 1.7));
    const sun = new THREE.DirectionalLight('#ffffff', 2);
    sun.position.set(2, 4, 5);
    s.add(sun);
    const cam = new THREE.PerspectiveCamera(28, el.clientWidth / el.clientHeight, 0.1, 20);
    cam.position.set(0, 0.95, 3.3);
    cam.lookAt(0, 0.6, 0);
    const clock = new THREE.Clock();
    const still = prefersReducedMotion();
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, clock.getDelta());
      const f = figure.current;
      if (f) {
        // Se anima aquí, no con las figuras del mapa
        f.userData.dispose?.();
        if (!still) f.userData.mixer?.update(dt);
        f.rotation.y = turn.current;
      }
      renderer.render(s, cam);
    };
    loop();
    return () => {
      cancelAnimationFrame(raf);
      renderer.dispose();
      renderer.domElement.remove();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    const s = scene.current;
    if (!s) return;
    const f = look?.drawing ? drawnFigure(look.drawing, true) : figureModel(characterFigure(race, className, look), () => new THREE.Group());
    f.position.y = 0.02;
    s.add(f);
    figure.current = f;
    return () => {
      f.userData.dispose?.();
      s.remove(f);
      f.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose();
      });
    };
  }, [race, className, JSON.stringify(look)]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div
      ref={host}
      className={big ? "mini-preview big" : "mini-preview"}
      role="img"
      aria-label={`Miniatura: ${race} ${className}`}
      title="Arrastra para girarla"
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={(e) => {
        if (e.buttons & 1) turn.current += e.movementX * 0.015;
      }}
    />
  );
}
