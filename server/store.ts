import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Campaign } from '../shared/types.ts';

interface Stored {
  campaign: Campaign;
  gmKeyHash: string;
  /** PIN de cada jugador que lo pidió (nombre en minúsculas → hash). No se manda a nadie. */
  pins?: Record<string, string>;
  /** Mesa de demostración: vive solo en memoria, no se guarda en disco ni en la base. */
  demo?: boolean;
}

const hash = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

/** Persistencia en archivos JSON (uno por campaña) con escritura diferida. */
export class Store {
  private cache = new Map<string, Stored>();
  private timers = new Map<string, NodeJS.Timeout>();
  readonly dir: string;
  /** Se llama con cada campaña escrita en disco (o null al borrarla), para copiarla a otro lado. */
  onWrite?: (id: string, json: string | null) => void;

  constructor(
    dataDir: string,
    private onSave?: (c: Campaign) => void,
  ) {
    this.dir = path.join(dataDir, 'campaigns');
    fs.mkdirSync(this.dir, { recursive: true });
    for (const f of fs.readdirSync(this.dir)) {
      if (!f.endsWith('.json')) continue;
      try {
        const s = JSON.parse(fs.readFileSync(path.join(this.dir, f), 'utf8')) as Stored;
        this.cache.set(s.campaign.id, s);
      } catch (e) {
        console.error(`No se pudo leer ${f}:`, e);
      }
    }
  }

  create(campaign: Campaign, demo = false): string {
    const gmKey = crypto.randomBytes(18).toString('base64url');
    this.cache.set(campaign.id, { campaign, gmKeyHash: hash(gmKey), ...(demo && { demo }) });
    this.flush(campaign.id);
    return gmKey;
  }

  get(id: string): Campaign | undefined {
    return this.cache.get(id)?.campaign;
  }

  /** Mesas de demostración abiertas, de la más vieja a la más nueva según su último cambio. */
  demos(): Campaign[] {
    return [...this.cache.values()].filter((s) => s.demo).map((s) => s.campaign).sort((a, b) => a.updatedAt - b.updatedAt);
  }

  byJoinCode(code: string): Campaign | undefined {
    const c = code.trim().toUpperCase();
    for (const s of this.cache.values()) if (s.campaign.joinCode === c) return s.campaign;
    return undefined;
  }

  checkGmKey(id: string, key: unknown): boolean {
    const s = this.cache.get(id);
    if (!s || typeof key !== 'string' || !key) return false;
    const a = Buffer.from(hash(key));
    const b = Buffer.from(s.gmKeyHash);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  hasPin(id: string, name: string): boolean {
    return !!this.cache.get(id)?.pins?.[name.toLowerCase()];
  }

  checkPin(id: string, name: string, pin: unknown): boolean {
    const want = this.cache.get(id)?.pins?.[name.toLowerCase()];
    if (!want) return true;
    if (typeof pin !== 'string' || !pin) return false;
    const a = Buffer.from(hash(`${id}:${pin}`));
    const b = Buffer.from(want);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  /** Pone (o quita, con null) el PIN de un jugador. */
  setPin(id: string, name: string, pin: string | null) {
    const s = this.cache.get(id);
    if (!s) return;
    const pins = { ...s.pins };
    if (pin) pins[name.toLowerCase()] = hash(`${id}:${pin}`);
    else delete pins[name.toLowerCase()];
    s.pins = pins;
    this.flush(id);
  }

  /** Nombres (en minúsculas) de los jugadores con PIN. */
  pinned(id: string): string[] {
    return Object.keys(this.cache.get(id)?.pins ?? {});
  }

  delete(id: string) {
    this.cache.delete(id);
    clearTimeout(this.timers.get(id));
    fs.rmSync(path.join(this.dir, `${id}.json`), { force: true });
    this.onWrite?.(id, null);
  }

  /** Marca la campaña como modificada; se guarda en disco tras 500 ms sin cambios. */
  touch(id: string) {
    clearTimeout(this.timers.get(id));
    this.timers.set(
      id,
      setTimeout(() => this.flush(id), 500),
    );
  }

  flush(id: string) {
    const s = this.cache.get(id);
    if (!s || s.demo) return;
    const file = path.join(this.dir, `${id}.json`);
    const tmp = `${file}.tmp`;
    const json = JSON.stringify(s);
    fs.writeFileSync(tmp, json);
    fs.renameSync(tmp, file);
    this.onWrite?.(id, json);
    this.onSave?.(s.campaign);
  }

  flushAll() {
    for (const [id, t] of this.timers) {
      clearTimeout(t);
      this.flush(id);
    }
    this.timers.clear();
  }
}
