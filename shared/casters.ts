// Monstruos que lanzan conjuros: sus conjuros, espacios y usos por día salen del texto de su bloque.
import type { Ability, Campaign, Character, Monster, Token } from './types.ts';
import { spellByName } from './spells.ts';
import { characterOf, monsterOf } from './turns.ts';
import { crValue } from './srd.ts';

interface Book {
  dc: number;
  atk: number;
  level: number;
  ability: Ability;
  slots: number[];
  spells: string[];
  daily: Record<string, number>; // -1 = a voluntad
}
const ABILITY: Record<string, Ability> = { inteligencia: 'int', sabiduria: 'wis', carisma: 'cha' };
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const books = new WeakMap<Monster, Book | null>();

function names(list: string): string[] {
  const out: string[] = [];
  for (const raw of list.split(/[,;.]/)) {
    const whole = spellByName(raw);
    if (whole) out.push(whole.id);
    else for (const part of raw.split(/ y /)) if (spellByName(part)) out.push(spellByName(part)!.id);
  }
  return out;
}

function read(m: Monster): Book | null {
  const text = plain(m.traits).split('\n').filter((l) => /(lanzamiento de conjuros|conjuros \(cd|magia innata)/.test(l)).join(' ');
  const dc = Number(/cd[^.\d]{0,40}(\d+)/.exec(text)?.[1] ?? 0);
  if (!dc) return null;
  const from = text.search(/lanzamiento de conjuros|conjuros \(cd|magia innata/);
  const body = text.slice(from);
  const b: Book = {
    dc,
    atk: Number(/\+(\d+) a impactar/.exec(body)?.[1] ?? /cd \d+, \+(\d+)/.exec(body)?.[1] ?? dc - 8),
    level: Number(/lanzador de conjuros de nivel (\d+)/.exec(body)?.[1] ?? Math.max(1, Math.min(20, Math.round(crValue(m.cr))))),
    ability: ABILITY[/(inteligencia|sabiduria|carisma)/.exec(body)?.[1] ?? 'carisma'],
    slots: [], spells: [], daily: {},
  };
  const add = (ids: string[], uses?: number) => {
    for (const id of ids) {
      if (!b.spells.includes(id)) b.spells.push(id);
      if (uses !== undefined) b.daily[id] = uses;
    }
  };
  for (const x of body.matchAll(/(trucos[^:]*|nivel (\d) \((\d+) espacios?\)|a voluntad|(\d+)\/dia[^:]*):\s*([^:]*?)(?=trucos|nivel \d|a voluntad|\d+\/dia|$)/g)) {
    if (x[2]) b.slots[Number(x[2]) - 1] = Number(x[3]);
    add(names(x[5]), x[4] ? Number(x[4]) : x[1] === 'a voluntad' ? -1 : undefined);
  }
  // «luces danzantes a voluntad; oscuridad y levitar 1/día cada uno»
  for (const x of body.matchAll(/(?:[:;]\s*)([^:;]*?)(?:\s*\([^)]*\))? (a voluntad|(\d+)\/dia)/g)) add(names(x[1]), x[3] ? Number(x[3]) : -1);
  b.slots = Array.from({ length: 9 }, (_, i) => b.slots[i] ?? 0);
  return b.spells.length ? b : null;
}

/** El monstruo como lanzador, con la misma forma que un personaje. null = no lanza conjuros. */
export function monsterCaster(m: Monster, t: Pick<Token, 'id' | 'name' | 'spent' | 'hp' | 'maxHp' | 'ac'>): Character | null {
  if (!books.has(m)) books.set(m, read(m));
  const b = books.get(m);
  if (!b) return null;
  return {
    id: '', name: t.name, player: '', race: '', className: '', level: b.level, ac: t.ac, maxHp: t.maxHp, hp: t.hp, tempHp: 0, speed: 30,
    abilities: m.abilities, saveProficiencies: [], attacks: [], color: '#e86a6a', imageUrl: '', notes: '', updatedAt: 0,
    spellAbility: b.ability, spells: b.spells.map((id) => ({ id, always: true })), slots: b.slots,
    slotsUsed: b.slots.map((_, i) => t.spent?.[`n${i + 1}`] ?? 0), fixed: { atk: b.atk, dc: b.dc },
    daily: Object.fromEntries(Object.entries(b.daily).map(([id, n]) => [id, n < 0 ? -1 : Math.max(0, n - (t.spent?.[`c:${id}`] ?? 0))])),
  };
}

export function casterOf(c: Pick<Campaign, 'characters' | 'monsters'>, t: Token): Character | undefined {
  const m = monsterOf(c, t);
  return characterOf(c, t) ?? (m && monsterCaster(m, t)) ?? undefined;
}

/** Espacio más bajo con el que puede lanzar ese conjuro (0 = sin espacio: truco o innato). null = no puede. */
export function lowestSlot(ch: Character, id: string, level: number): number | null {
  if (level === 0 || ch.daily?.[id] === -1) return 0;
  if (ch.daily?.[id] !== undefined) return ch.daily[id] > 0 ? 0 : null;
  for (let n = level; n <= 9; n++) if ((ch.slots?.[n - 1] ?? 0) > (ch.slotsUsed?.[n - 1] ?? 0)) return n;
  return null;
}
