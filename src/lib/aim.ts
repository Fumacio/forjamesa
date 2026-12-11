// Puntería compartida entre la barra de acciones y el mapa: la barra dice qué se está apuntando y el mapa
// devuelve a quién (o dónde) se hizo clic. También guarda el resultado de la última acción.
import { useSyncExternalStore } from 'react';
import type { Area, Point } from '../../shared/areas.ts';

export interface Aim {
  from: string | null; // ficha que actúa
  max: number; // alcance en pies
  ok: Set<string>; // a quiénes se puede elegir ahora
  picked: string[];
  friendly: boolean;
  area: Area | null;
  at: Point | null; // dónde quedó puesta el área
}
export interface Outcome {
  who: string; // id de la ficha que actuó
  lines: string[];
}

let aim: Aim | null = null;
let handlers: { pick: (id: string) => void; place: (at: Point) => void } | null = null;
let outcome: Outcome | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};

export function setAim(next: Aim | null, h: typeof handlers = null) {
  handlers = h;
  if (next === aim) return;
  aim = next;
  emit();
}
export const getAim = () => aim;
export const useAim = () => useSyncExternalStore(subscribe, getAim);
export const aimPick = (id: string) => handlers?.pick(id);
export const aimPlace = (at: Point) => handlers?.place(at);

export function setOutcome(next: Outcome | null) {
  outcome = next;
  emit();
}
export const useOutcome = () => useSyncExternalStore(subscribe, () => outcome);
