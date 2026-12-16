import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Campaign } from '../shared/types.ts';

interface Stored {
  campaign: Campaign;
  gmKeyHash: string;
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

  create(campaign: Campaign): string {
    const gmKey = crypto.randomBytes(18).toString('base64url');
    this.cache.set(campaign.id, { campaign, gmKeyHash: hash(gmKey) });
    this.flush(campaign.id);
    return gmKey;
  }

  get(id: string): Campaign | undefined {
    return this.cache.get(id)?.campaign;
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
    if (!s) return;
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
