// Copias de seguridad: un archivo con la campaña y sus imágenes, y copias automáticas en el servidor.
import fs from 'node:fs';
import path from 'node:path';
import { nanoid } from 'nanoid';
import type { Campaign } from '../shared/types.ts';
import { journalFromNotes, newCampaign } from './reducer.ts';
import { cleanHomebrew } from '../shared/homebrew.ts';

const FORMAT = 'forjamesa-copia';
const EVERY = 30 * 60_000;
const KEEP = 12;
const URLS = /\/uploads\/([\w-]+\.(?:png|jpe?g|webp|gif|mp3|ogg|m4a|wav))/g;

export class BackupError extends Error {}

/** ¿El contenido es de verdad una imagen o un audio? (por sus primeros bytes) */
export function looksLikeMedia(b: Buffer): boolean {
  const s = b.subarray(0, 12).toString('latin1');
  return (
    s.startsWith('\x89PNG') || s.startsWith('\xff\xd8\xff') || s.startsWith('GIF8') || (s.startsWith('RIFF') && /WEBP|WAVE/.test(s.slice(8, 12))) ||
    s.startsWith('OggS') || s.startsWith('ID3') || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) || s.slice(4, 8) === 'ftyp'
  );
}

/** Campaña completa con las imágenes y la música que usa, lista para guardar en un archivo. */
export function exportCampaign(c: Campaign, uploads: string) {
  const files: Record<string, string> = {};
  for (const [, name] of JSON.stringify(c).matchAll(URLS)) {
    if (files[name]) continue;
    try {
      files[name] = fs.readFileSync(path.join(uploads, name)).toString('base64');
    } catch {
      /* el archivo ya no está: la copia sigue siendo válida sin él */
    }
  }
  return { format: FORMAT, version: 1, savedAt: Date.now(), campaign: c, files };
}

const list = <T>(v: unknown): T[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);

/** Crea una campaña nueva a partir de un archivo de copia. No toca ninguna existente. */
export function importCampaign(raw: unknown, uploads: string): Campaign {
  const b = raw as { format?: string; campaign?: Partial<Campaign>; files?: Record<string, unknown> } | null;
  if (b?.format !== FORMAT || !b.campaign || typeof b.campaign !== 'object') throw new BackupError('Ese archivo no es una copia de ForjaMesa');
  const renamed = new Map<string, string>();
  for (const [name, data] of Object.entries(b.files ?? {}).slice(0, 500)) {
    const m = /^[\w-]+\.(png|jpe?g|webp|gif|mp3|ogg|m4a|wav)$/.exec(name);
    if (!m || typeof data !== 'string') continue;
    const buf = Buffer.from(data, 'base64');
    if (!looksLikeMedia(buf)) continue;
    const fresh = `${nanoid(12)}.${m[1]}`;
    fs.writeFileSync(path.join(uploads, fresh), buf);
    renamed.set(name, fresh);
  }
  const src = JSON.parse(JSON.stringify(b.campaign).replace(URLS, (all, n: string) => (renamed.has(n) ? `/uploads/${renamed.get(n)}` : all))) as Partial<Campaign>;
  const base = newCampaign(String(src.name ?? ''), String(src.description ?? ''));
  const map = (m: unknown) => {
    const x = { ...base.map, ...((m && typeof m === 'object' ? m : {}) as Campaign['map']) };
    const size = (v: unknown, d: number) => Math.min(120, Math.max(5, Math.round(Number(v)) || d));
    return { ...x, cols: size(x.cols, 30), rows: size(x.rows, 20), revealed: Array.isArray(x.revealed) ? x.revealed : [], walls: list<NonNullable<Campaign['map']['walls']>[number]>(x.walls), traps: list<NonNullable<Campaign['map']['traps']>[number]>(x.traps) };
  };
  const combat = (v: unknown) => ({ ...base.combat, ...((v && typeof v === 'object' ? v : {}) as Campaign['combat']) });
  const tokens = (v: unknown) => list<Campaign['tokens'][number]>(v).map((t) => ({ ...t, conditions: Array.isArray(t.conditions) ? t.conditions : [], owner: String(t.owner ?? ''), name: String(t.name ?? 'Ficha') }));
  try {
    return {
      ...base,
      characters: list<Campaign['characters'][number]>(src.characters).map((c) => ({ ...c, player: String(c.player ?? ''), attacks: list(c.attacks), saveProficiencies: Array.isArray(c.saveProficiencies) ? c.saveProficiencies : [] })),
      monsters: list(src.monsters), tokens: tokens(src.tokens), combat: combat(src.combat), map: map(src.map),
      journal: src.journal ?? journalFromNotes(list((src as { notes?: unknown }).notes)), chat: list<Campaign['chat'][number]>(src.chat).slice(-300),
      mapId: src.mapId, mapName: src.mapName, partyMapId: src.partyMapId,
      maps: list<NonNullable<Campaign['maps']>[number]>(src.maps).map((m) => ({ ...m, map: map(m.map), tokens: tokens(m.tokens), combat: combat(m.combat) })),
      encounters: list(src.encounters), loot: src.loot, sounds: list(src.sounds), ambience: undefined, homebrew: cleanHomebrew(src.homebrew),
    };
  } catch {
    throw new BackupError('La copia está dañada');
  }
}

// ---------- Copias automáticas ----------

const folder = (dataDir: string, id: string) => path.join(dataDir, 'backups', id.replace(/[^\w-]/g, ''));

export function listCopies(dataDir: string, id: string): { at: number; kb: number }[] {
  try {
    return fs.readdirSync(folder(dataDir, id)).flatMap((f) => {
      const at = Number(/^(\d+)\.json$/.exec(f)?.[1]);
      return at ? [{ at, kb: Math.ceil(fs.statSync(path.join(folder(dataDir, id), f)).size / 1024) }] : [];
    }).sort((a, b) => b.at - a.at);
  } catch {
    return [];
  }
}

/** Guarda una copia; sin `force`, como mucho una cada media hora. Se conservan las últimas. */
export function saveCopy(dataDir: string, c: Campaign, force = false): boolean {
  const copies = listCopies(dataDir, c.id);
  const now = Date.now();
  if (!force && copies[0] && now - copies[0].at < EVERY) return false;
  const dir = folder(dataDir, c.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${now}.json`), JSON.stringify(c));
  for (const old of copies.slice(KEEP - 1)) fs.rmSync(path.join(dir, `${old.at}.json`), { force: true });
  return true;
}

/** Devuelve la campaña a como estaba en una copia (el código de invitación no cambia). */
export function restoreCopy(dataDir: string, c: Campaign, at: number) {
  let old: Campaign;
  try {
    old = JSON.parse(fs.readFileSync(path.join(folder(dataDir, c.id), `${Math.round(at)}.json`), 'utf8'));
  } catch {
    throw new BackupError('Esa copia ya no existe');
  }
  saveCopy(dataDir, c, true);
  const keep = { id: c.id, joinCode: c.joinCode, createdAt: c.createdAt };
  for (const k of Object.keys(c)) delete (c as unknown as Record<string, unknown>)[k];
  Object.assign(c, old, keep, { updatedAt: Date.now() });
}

export const deleteCopies = (dataDir: string, id: string) => fs.rmSync(folder(dataDir, id), { recursive: true, force: true });
