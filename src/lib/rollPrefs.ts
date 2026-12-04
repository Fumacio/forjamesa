// Preferencia de tirada pública o privada, compartida por chat, barra rápida, fichas y bestiario.
import { useSyncExternalStore } from 'react';

const KEY = 'forjamesa.tiradaPrivada';
let privateRoll = (() => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
})();
const subs = new Set<() => void>();

/** true = privada (el DM la ve solo él; un jugador se la manda solo al DM). */
export const isPrivateRoll = () => privateRoll;

export function setPrivateRoll(v: boolean) {
  privateRoll = v;
  try {
    localStorage.setItem(KEY, v ? '1' : '0');
  } catch {
    /* sin almacenamiento */
  }
  subs.forEach((f) => f());
}

export function usePrivateRoll(): boolean {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => privateRoll,
  );
}

// ---------- Skin de los dados ----------

const SKIN_KEY = 'forjamesa.skinDados';
let diceSkin = (() => {
  try {
    return localStorage.getItem(SKIN_KEY) ?? 'marfil';
  } catch {
    return 'marfil';
  }
})();
const skinSubs = new Set<() => void>();

export const getDiceSkin = () => diceSkin;

export function setDiceSkin(id: string) {
  diceSkin = id;
  try {
    localStorage.setItem(SKIN_KEY, id);
  } catch {
    /* sin almacenamiento */
  }
  skinSubs.forEach((f) => f());
}

export function useDiceSkin(): string {
  return useSyncExternalStore(
    (cb) => {
      skinSubs.add(cb);
      return () => skinSubs.delete(cb);
    },
    () => diceSkin,
  );
}
