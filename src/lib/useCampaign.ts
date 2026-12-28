import { API_URL } from './api';
import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { Action, CampaignView, DiceEvent, Ping, Pop, SpellFx } from '../../shared/types.ts';
import { getDiceSkin } from './rollPrefs.ts';
import { setOutcome, type Outcome } from './aim.ts';
import { applyHomebrew } from '../../shared/homebrew.ts';
import { applyPatch, type Patch } from '../../shared/patch.ts';

export type Dispatch = (action: Action) => Promise<boolean>;

const SKINNED = new Set<Action['type']>(['chat/roll', 'chat/send', 'spell/cast', 'turn/attack', 'turn/act', 'feature/use', 'effect/use']);

/** Acciones cuyo resultado se muestra en la barra. */
const ACTS = new Set<Action['type']>(['turn/attack', 'turn/act', 'spell/cast', 'feature/use', 'effect/use']);

export interface CampaignConnection {
  state: CampaignView | null;
  connected: boolean;
  error: string | null;
  kicked: string | null;
  dispatch: Dispatch;
  pings: (Ping & { id: number })[];
  sendPing: (p: Omit<Ping, 'by'>) => void;
  toast: string | null;
  /** Tiradas recientes (para el sonido y los dados 3D). */
  dice: DiceEvent[];
  /** Conjuros recién lanzados que se están dibujando en el mapa. */
  fx: (SpellFx & { id: string })[];
  /** Daño, curación y fallos que flotan sobre las fichas. */
  pops: LivePop[];
  /** El nombre tiene PIN y falta (o es incorrecto). */
  needPin: boolean;
  /** Pone o quita (null) el PIN del propio jugador. */
  setPin: (pin: string | null) => Promise<string | null>;
  /** El DM quita el PIN de un jugador. */
  clearPin: (name: string) => Promise<string | null>;
}
export type LivePop = Pop & { key: number; born: number };

export function useCampaign(campaignId: string, name: string, gmKey?: string, pin?: string, previewKey?: string): CampaignConnection {
  const [state, setState] = useState<CampaignView | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kicked, setKicked] = useState<string | null>(null);
  const [needPin, setNeedPin] = useState(false);
  const [pings, setPings] = useState<(Ping & { id: number })[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [dice, setDice] = useState<DiceEvent[]>([]);
  const [fx, setFx] = useState<(SpellFx & { id: string })[]>([]);
  const [pops, setPops] = useState<LivePop[]>([]);
  const socketRef = useRef<Socket | null>(null);
  const toastTimer = useRef<number>();

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    if (!name && !gmKey) return;
    const socket = io(API_URL || undefined, { auth: { campaignId, name, gmKey, pin, previewKey, patches: 1 }, transports: ['websocket', 'polling'] });
    socketRef.current = socket;
    socket.on('connect', () => {
      setConnected(true);
      setError(null);
      setNeedPin(false);
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', (e: Error & { data?: { pin?: boolean } }) => {
      setError(e.message);
      // La mesa se borró mientras estaba abierta (por ejemplo, una demo tras reiniciarse el servidor)
      if (e.message === 'Campaña no encontrada') setKicked('Esta mesa ya no está disponible. Si era una demo, puedes abrir otra desde el inicio.');
      setNeedPin(!!e.data?.pin);
    });
    // Primero llega el estado entero y después solo los cambios, numerados
    let current: CampaignView | null = null;
    let seq = 0;
    const show = (s: CampaignView) => {
      if (s.homebrew !== current?.homebrew || !current) applyHomebrew(s.homebrew); // razas y clases propias de esta campaña
      current = s;
      setState(s);
    };
    socket.on('state', (s: CampaignView, n?: number) => {
      seq = n ?? 0;
      show(s);
    });
    socket.on('patch', (p: Patch) => {
      const next = current && p.seq === seq + 1 ? applyPatch(current, p) : null;
      if (!next) return void socket.emit('resync');
      seq = p.seq;
      show(next);
    });
    socket.on('kicked', (msg: string) => setKicked(msg));
    socket.on('dice', (d: DiceEvent) => {
      setDice((list) => [...list.slice(-9), d]);
      window.setTimeout(() => setDice((list) => list.filter((x) => x.id !== d.id)), 8000);
    });
    socket.on('fx', (f: SpellFx & { id: string }) => {
      setFx((list) => [...list.slice(-5), f]);
      window.setTimeout(() => setFx((list) => list.filter((x) => x.id !== f.id)), 3200);
    });
    // Lo que hizo tu acción después de esperar la reacción de otro
    socket.on('said', (o: Outcome) => setOutcome(o));
    socket.on('pops', (list: Pop[]) => {
      // Varios sobre la misma ficha salen uno detrás de otro
      const born = Date.now();
      const fresh = list.map((p, i) => ({ ...p, key: born + Math.random(), born: born + 260 * list.slice(0, i).filter((x) => x.id === p.id).length }));
      setPops((cur) => [...cur, ...fresh].slice(-60));
      window.setTimeout(() => setPops((cur) => cur.filter((x) => !fresh.includes(x))), 2600);
    });
    socket.on('ping-map', (p: Ping) => {
      const id = Date.now() + Math.random();
      setPings((list) => [...list, { ...p, id }]);
      window.setTimeout(() => setPings((list) => list.filter((x) => x.id !== id)), 2200);
    });
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [campaignId, name, gmKey, pin, previewKey]);

  const dispatch = useCallback<Dispatch>(
    (action) =>
      new Promise((resolve) => {
        const s = socketRef.current;
        if (!s || !s.connected) {
          showToast('Sin conexión con el servidor');
          return resolve(false);
        }
        // Las tiradas viajan con la skin de dados de quien tira, para que todos la vean igual
        if (SKINNED.has(action.type)) action = { skin: getDiceSkin(), ...action } as Action;
        s.timeout(8000).emit('action', action, (err: Error | null, res?: { ok: boolean; error?: string; said?: string[] }) => {
          if (err) {
            showToast('El servidor no respondió');
            return resolve(false);
          }
          if (!res?.ok) showToast(res?.error ?? 'Error');
          else if (ACTS.has(action.type)) setOutcome({ who: 'tokenId' in action && action.tokenId ? action.tokenId : 'characterId' in action ? action.characterId : '', lines: res.said ?? [] });
          else if (action.type === 'combat/next' || action.type === 'combat/prev') setOutcome(null);
          else if (action.type.startsWith('history/') && res.said?.[0]) showToast(res.said[0]);
          resolve(!!res?.ok);
        });
      }),
    [showToast],
  );

  const pinCall = useCallback(
    (event: string, arg: string | null) =>
      new Promise<string | null>((resolve) => {
        const s = socketRef.current;
        if (!s?.connected) return resolve('Sin conexión con el servidor');
        s.timeout(8000).emit(event, arg, (err: Error | null, res?: { ok: boolean; error?: string }) => resolve(err ? 'El servidor no respondió' : res?.ok ? null : (res?.error ?? 'Error')));
      }),
    [],
  );
  const setPin = useCallback((p: string | null) => pinCall('set-pin', p), [pinCall]);
  const clearPin = useCallback((n: string) => pinCall('clear-pin', n), [pinCall]);

  const sendPing = useCallback((p: Omit<Ping, 'by'>) => socketRef.current?.emit('ping-map', p), []);

  return { state, connected, error, kicked, dispatch, pings, sendPing, toast, dice, fx, pops, needPin, setPin, clearPin };
}

/** Petición al servidor con la clave de DM. */
export async function gmFetch(url: string, gmKey: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, { ...init, headers: { ...init.headers, 'x-gm-key': gmKey } });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'No se pudo completar');
  return res;
}

export async function uploadImage(campaignId: string, file: File): Promise<string> {
  const fd = new FormData();
  fd.append('file', file);
  const res = await fetch(`${API_URL}/api/campaigns/${campaignId}/upload`, { method: 'POST', body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? 'No se pudo subir la imagen');
  return data.url as string;
}
