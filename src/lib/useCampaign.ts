import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { Action, CampaignView, DiceEvent, Ping } from '../../shared/types.ts';
import { getDiceSkin } from './rollPrefs.ts';

export type Dispatch = (action: Action) => Promise<boolean>;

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
}

export function useCampaign(campaignId: string, name: string, gmKey?: string): CampaignConnection {
  const [state, setState] = useState<CampaignView | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kicked, setKicked] = useState<string | null>(null);
  const [pings, setPings] = useState<(Ping & { id: number })[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [dice, setDice] = useState<DiceEvent[]>([]);
  const socketRef = useRef<Socket | null>(null);
  const toastTimer = useRef<number>();

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    if (!name && !gmKey) return;
    const socket = io({ auth: { campaignId, name, gmKey }, transports: ['websocket', 'polling'] });
    socketRef.current = socket;
    socket.on('connect', () => {
      setConnected(true);
      setError(null);
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', (e) => setError(e.message));
    socket.on('state', (s: CampaignView) => setState(s));
    socket.on('kicked', (msg: string) => setKicked(msg));
    socket.on('dice', (d: DiceEvent) => {
      setDice((list) => [...list.slice(-9), d]);
      window.setTimeout(() => setDice((list) => list.filter((x) => x.id !== d.id)), 8000);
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
  }, [campaignId, name, gmKey]);

  const dispatch = useCallback<Dispatch>(
    (action) =>
      new Promise((resolve) => {
        const s = socketRef.current;
        if (!s || !s.connected) {
          showToast('Sin conexión con el servidor');
          return resolve(false);
        }
        // Las tiradas viajan con la skin de dados de quien tira, para que todos la vean igual
        if ((action.type === 'chat/roll' || action.type === 'chat/send') && !action.skin) action = { ...action, skin: getDiceSkin() };
        s.timeout(8000).emit('action', action, (err: Error | null, res?: { ok: boolean; error?: string }) => {
          if (err) {
            showToast('El servidor no respondió');
            return resolve(false);
          }
          if (!res?.ok) showToast(res?.error ?? 'Error');
          resolve(!!res?.ok);
        });
      }),
    [showToast],
  );

  const sendPing = useCallback((p: Omit<Ping, 'by'>) => socketRef.current?.emit('ping-map', p), []);

  return { state, connected, error, kicked, dispatch, pings, sendPing, toast, dice };
}

export async function uploadImage(campaignId: string, file: File): Promise<string> {
  const fd = new FormData();
  fd.append('file', file);
  const res = await fetch(`/api/campaigns/${campaignId}/upload`, { method: 'POST', body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? 'No se pudo subir la imagen');
  return data.url as string;
}
