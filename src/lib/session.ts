// Datos locales del navegador: campañas conocidas, clave de DM y nombre de jugador.

export interface KnownCampaign {
  id: string;
  name: string;
  gmKey?: string;
  playerName?: string;
  playerPin?: string;
  demo?: boolean; // mesa de prueba temporal: no aparece en la lista
  lastOpened: number;
}

const KEY = 'forjamesa.campaigns';
const NAME_KEY = 'forjamesa.name';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* almacenamiento no disponible */
  }
}

export const knownCampaigns = (): KnownCampaign[] =>
  read<KnownCampaign[]>(KEY, []).sort((a, b) => b.lastOpened - a.lastOpened);

export const getKnown = (id: string) => knownCampaigns().find((c) => c.id === id);

export function remember(entry: Partial<KnownCampaign> & { id: string }) {
  const list = knownCampaigns();
  const i = list.findIndex((c) => c.id === entry.id);
  const merged = { ...(i >= 0 ? list[i] : { name: '', lastOpened: 0 }), ...entry, lastOpened: Date.now() } as KnownCampaign;
  if (i >= 0) list[i] = merged;
  else list.push(merged);
  write(KEY, list);
}

/** Campañas propias, sin las mesas de prueba. */
export const myCampaigns = () => knownCampaigns().filter((c) => !c.demo);

/** Recuerda la mesa de prueba nueva y olvida las anteriores. */
export function rememberDemo(id: string, name: string, gmKey: string) {
  write(KEY, myCampaigns());
  remember({ id, name, gmKey, demo: true });
}

export function forget(id: string) {
  write(KEY, knownCampaigns().filter((c) => c.id !== id));
}

export const savedName = () => read<string>(NAME_KEY, '');
export const saveName = (n: string) => write(NAME_KEY, n);

export function uid() {
  return Math.random().toString(36).slice(2, 10);
}
