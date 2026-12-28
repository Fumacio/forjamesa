import { useEffect, useRef, useState } from 'react';

const KEY = 'forjamesa.charlotte';
const read = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

/** Charlotte, la gata tabaxi de la mesa, bailando abajo a la izquierda. Está oculta hasta que alguien la llama. */
export default function Mascota() {
  const [on, setOn] = useState(read);
  const [video, setVideo] = useState(true);
  const ref = useRef<HTMLVideoElement>(null);
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Safari reproduce el WebM sin transparencia: ahí va la versión WebP
  const safari = /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent);

  const toggle = (v: boolean) => {
    setOn(v);
    try {
      localStorage.setItem(KEY, v ? '1' : '0');
    } catch {
      /* sin almacenamiento */
    }
  };
  useEffect(() => {
    ref.current?.play().catch(() => setVideo(false));
  }, [on]);

  // Si la barra de acciones llega hasta su esquina, sube para no taparla
  const box = useRef<HTMLDivElement>(null);
  const [lift, setLift] = useState(0);
  useEffect(() => {
    const area = box.current?.parentElement;
    if (!area) return;
    const measure = () => {
      const bar = area.querySelector('.quickbar')?.getBoundingClientRect();
      const r = area.getBoundingClientRect();
      setLift(bar && bar.left - r.left < (box.current?.offsetWidth ?? 0) + 14 ? Math.round(r.bottom - bar.top) : 0);
    };
    const size = new ResizeObserver(measure);
    const watch = () => {
      size.disconnect();
      size.observe(area);
      const bar = area.querySelector('.quickbar');
      if (bar) size.observe(bar);
    };
    const dom = new MutationObserver(watch);
    dom.observe(area, { childList: true });
    watch();
    return () => {
      size.disconnect();
      dom.disconnect();
    };
  }, [on]);

  if (!on)
    return (
      <button className="mascota-show" onClick={() => toggle(true)} title="Mostrar a Charlotte" aria-label="Mostrar a Charlotte">
        🐾
      </button>
    );
  return (
    <div className="mascota" ref={box} style={{ ['--lift' as string]: `${lift}px` }}>
      {video && !still && !safari ? (
        <video ref={ref} src="/mascota/charlotte.webm" muted loop autoPlay playsInline disablePictureInPicture aria-label="Charlotte bailando" onError={() => setVideo(false)} />
      ) : (
        <img src={still ? '/mascota/charlotte-quieta.webp' : '/mascota/charlotte.webp'} alt="Charlotte bailando" draggable={false} />
      )}
      <button onClick={() => toggle(false)} title="Ocultar a Charlotte" aria-label="Ocultar a Charlotte">
        ✕
      </button>
    </div>
  );
}
