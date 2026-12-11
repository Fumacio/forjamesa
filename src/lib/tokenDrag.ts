import type { PointerEvent as ReactPointerEvent } from 'react';

/** Lo que se arrastra desde una lista al mapa. */
export interface DragItem {
  kind: 'character' | 'monster';
  id: string;
  name: string;
  size: number; // casillas por lado
  hidden?: boolean;
}

/** El tablero responde si el puntero está sobre el mapa; en 'drop' además coloca la ficha. */
type Target = (phase: 'move' | 'drop' | 'end', item: DragItem, clientX: number, clientY: number) => boolean;
let target: Target | null = null;
export const setDropTarget = (fn: Target | null) => {
  target = fn;
};

/** Empieza al mover unos píxeles, así un clic normal sigue seleccionando. Vale con ratón, lápiz y dedo. */
export function startTokenDrag(e: ReactPointerEvent<HTMLElement>, item: DragItem) {
  if (e.button !== 0 || !e.isPrimary) return;
  const source = e.currentTarget;
  const { pointerId, clientX: x0, clientY: y0 } = e;
  let ghost: HTMLElement | null = null;

  const begin = () => {
    ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    const pic = source.querySelector('.avatar, .cr-badge')?.cloneNode(true);
    if (pic) ghost.append(pic);
    const label = document.createElement('span');
    label.textContent = item.name;
    ghost.append(label);
    document.body.append(ghost);
    document.body.classList.add('dragging-token');
  };
  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return;
    if (!ghost) {
      if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      begin();
    }
    ghost!.style.transform = `translate(${ev.clientX}px, ${ev.clientY}px)`;
    ghost!.classList.toggle('ok', !!target?.('move', item, ev.clientX, ev.clientY));
  };
  const finish = (ev?: PointerEvent) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    window.removeEventListener('keydown', key, true);
    if (!ghost) return;
    // Antes de quitar la clase: en pantallas angostas es la que aparta el panel de encima del mapa
    if (ev) target?.('drop', item, ev.clientX, ev.clientY);
    target?.('end', item, 0, 0);
    ghost.remove();
    document.body.classList.remove('dragging-token');
    // Soltar sobre la misma lista no cuenta como clic
    const swallow = (c: MouseEvent) => c.stopPropagation();
    source.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => source.removeEventListener('click', swallow, true));
  };
  const up = (ev: PointerEvent) => ev.pointerId === pointerId && finish(ev);
  const cancel = (ev: PointerEvent) => ev.pointerId === pointerId && finish();
  const key = (ev: KeyboardEvent) => {
    if (ev.key !== 'Escape') return;
    ev.stopPropagation();
    finish();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cancel);
  window.addEventListener('keydown', key, true);
}
