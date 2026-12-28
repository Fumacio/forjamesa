import { useEffect, useRef, useState } from 'react';
import type { CampaignView } from '../../shared/types.ts';

const SOUND_KEY = 'forjamesa.sonido';

/** Dos notas suaves sintetizadas (sin archivos de audio). */
export function chime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [659.25, 987.77].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const t0 = ctx.currentTime + i * 0.16;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.18, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.55);
    });
    window.setTimeout(() => ctx.close(), 1200);
  } catch {
    /* audio no disponible */
  }
}

/**
 * Avisa cuando empieza el turno de una ficha que controlo (jugadores) o, para el DM,
 * cuando un jugador termina su turno: sonido opcional y título de la pestaña parpadeando.
 */
export function useTurnAlert(state: CampaignView | null) {
  const [sound, setSoundState] = useState(() => {
    try {
      return localStorage.getItem(SOUND_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const prevTurn = useRef<string | null>(null);
  const [myTurn, setMyTurn] = useState(false);

  const setSound = (on: boolean) => {
    setSoundState(on);
    try {
      localStorage.setItem(SOUND_KEY, on ? '1' : '0');
    } catch {
      /* sin almacenamiento */
    }
  };

  const turnId = state?.combat.active ? state.combat.turnTokenId : null;
  useEffect(() => {
    if (!state) return;
    const first = prevTurn.current === null && turnId !== null;
    const changed = turnId !== prevTurn.current;
    prevTurn.current = turnId;
    if (!changed || !turnId) {
      if (!turnId) setMyTurn(false);
      return;
    }
    const t = state.tokens.find((x) => x.id === turnId);
    const mine = !!t && !state.me.isGm && t.owner !== '' && t.owner.toLowerCase() === state.me.name.toLowerCase();
    setMyTurn(mine);
    if (mine && !first && sound) chime();
  }, [turnId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Título parpadeante mientras sea tu turno y la pestaña no esté a la vista
  useEffect(() => {
    if (!myTurn || !state) return;
    const base = `${state.name} — ForjaMesa`;
    let on = false;
    const iv = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        document.title = base;
        return;
      }
      on = !on;
      document.title = on ? '⚔ ¡Es tu turno!' : base;
    }, 1000);
    return () => {
      window.clearInterval(iv);
      document.title = base;
    };
  }, [myTurn, state?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  return { sound, setSound, myTurn };
}
