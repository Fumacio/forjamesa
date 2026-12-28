// Lo que el DM prepara sobre la mesa: mapas, encuentros, grupos de fichas, paredes, botín y ambiente.
import { nanoid } from 'nanoid';
import type { Action, Ambience, Campaign, MapState, SavedMap, Token, Wall } from '../shared/types.ts';
import { addItem, cleanCoins, cleanItem, COINS } from '../shared/items.ts';
import { addCondition } from './combat.ts';
import { visibleCells } from '../shared/vision.ts';

export interface TableDeps {
  gm: boolean;
  canControl: (t: Token) => boolean;
  ownsCharacter: (id: string) => boolean;
  requireGm: () => void;
  fail: (msg: string) => never;
  say: (text: string) => void;
  damage: (t: Token, n: number) => void;
  addMonster: (id: string, count: number, hidden: boolean, at?: { x: number; y: number }) => void;
  remove: (ids: string[]) => void;
}

const int = (n: unknown, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(n)) || 0));

export const blankMap = (): MapState => ({
  background: '/textures/mazmorra.jpg', bgTile: 4, cols: 30, rows: 20, cellPx: 64, showGrid: true, fogEnabled: false, revealed: [], feetPerCell: 5,
});

// ---------- Sonido ----------

const cleanTracks = (list: unknown): Ambience['tracks'] =>
  (Array.isArray(list) ? list : []).slice(0, 6).map((t) => ({ id: String(t?.id ?? '').slice(0, 40), volume: Math.max(0, Math.min(1, Number(t?.volume) || 0)) }));

/** La música de combate del mapa entra con la iniciativa y al terminar vuelve lo que sonaba. */
export function battleMusic(c: Campaign, on: boolean) {
  if (on && c.map.sound?.combate?.length) c.ambience = { tracks: c.map.sound.combate, before: c.ambience?.before ?? c.ambience?.tracks ?? [] };
  else if (!on && c.ambience?.before) c.ambience = { tracks: c.ambience.before };
}

// ---------- Mapas ----------

const current = (c: Campaign): SavedMap => ({ id: (c.mapId ??= nanoid(8)), name: (c.mapName ??= 'Mapa 1'), map: c.map, tokens: c.tokens, combat: c.combat, effects: c.effects });

/** Los datos de un personaje mandan sobre la ficha que quedó guardada en otro mapa. */
function syncPcs(c: Campaign, tokens: Token[]) {
  return tokens.filter((t) => {
    if (t.kind !== 'pc') return true;
    const ch = c.characters.find((x) => x.id === t.refId);
    if (ch) Object.assign(t, { hp: ch.hp, maxHp: ch.maxHp, tempHp: ch.tempHp, ac: ch.ac, name: ch.name, color: ch.color, imageUrl: ch.imageUrl, owner: ch.player });
    return !!ch;
  });
}

/** Pone en juego otro mapa guardado y guarda el que estaba. */
export function swapTo(c: Campaign, id: string): boolean {
  const here = current(c);
  if (id === here.id) return true;
  const next = c.maps?.find((m) => m.id === id);
  if (!next) return false;
  c.maps = [...c.maps!.filter((m) => m.id !== id), here];
  Object.assign(c, { mapId: next.id, mapName: next.name, map: next.map, tokens: syncPcs(c, next.tokens), combat: next.combat, effects: next.effects });
  if (!c.effects) delete c.effects;
  return true;
}

/** Si el DM está preparando otro mapa, hace `fn` sobre el que tienen delante los jugadores. */
export function onPartyMap<T>(c: Campaign, fn: () => T): T {
  const back = c.mapId;
  if (!c.partyMapId || c.partyMapId === back || !c.maps?.some((m) => m.id === c.partyMapId)) return fn();
  swapTo(c, c.partyMapId);
  try {
    return fn();
  } finally {
    swapTo(c, back!);
  }
}

/** Busca sitio libre para una ficha lo más cerca posible de un punto. */
export function freeNear(c: Campaign, at: { x: number; y: number }, size = 1): { x: number; y: number } {
  const busy = c.tokens.filter((t) => t.onMap && !t.prop);
  const free = (x: number, y: number) =>
    x >= 0 && y >= 0 && x + size <= c.map.cols && y + size <= c.map.rows && !busy.some((t) => x < t.x + t.size && t.x < x + size && y < t.y + t.size && t.y < y + size);
  for (let r = 0; r < Math.max(c.map.cols, c.map.rows); r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && free(at.x + dx, at.y + dy)) return { x: at.x + dx, y: at.y + dy };
  return { x: int(at.x, 0, c.map.cols - 1), y: int(at.y, 0, c.map.rows - 1) };
}

// ---------- Visión ----------

/** Apunta en el mapa las casillas que el grupo ya vio. */
export function explore(c: Campaign) {
  if (!c.map.vision) return;
  const pcs = c.tokens.filter((t) => t.kind === 'pc' && t.onMap);
  const known = new Set(c.map.explored ?? []);
  const before = known.size;
  for (const k of visibleCells(c, pcs)) known.add(k);
  if (known.size !== before) c.map.explored = [...known];
}

const cleanWall = (c: Campaign, w: Omit<Wall, 'id'>): Wall | null => {
  const p = { x1: int(w.x1, 0, c.map.cols), y1: int(w.y1, 0, c.map.rows), x2: int(w.x2, 0, c.map.cols), y2: int(w.y2, 0, c.map.rows) };
  return p.x1 === p.x2 && p.y1 === p.y2 ? null : { id: nanoid(6), ...p, ...(w.door ? { door: true } : {}) };
};

/** Pies de una ficha al punto medio de una puerta. */
const doorDistance = (c: Campaign, t: Token, w: Wall) => {
  const dx = Math.max(0, Math.abs((w.x1 + w.x2) / 2 - (t.x + t.size / 2)) - t.size / 2);
  const dy = Math.max(0, Math.abs((w.y1 + w.y2) / 2 - (t.y + t.size / 2)) - t.size / 2);
  return Math.max(dx, dy) * c.map.feetPerCell;
};

/** Devuelve false si la acción no es de este grupo. */
export function tableAction(c: Campaign, a: Action, d: TableDeps): boolean {
  switch (a.type) {
    // ---------- Grupos de fichas ----------
    case 'token/duplicate': {
      d.requireGm();
      const t = c.tokens.find((x) => x.id === a.id);
      if (!t) return d.fail('Ficha no encontrada');
      if (t.kind === 'pc') return d.fail('Un personaje no se puede duplicar');
      const base = t.name.replace(/ \d+$/, '');
      const n = Math.max(1, ...c.tokens.filter((x) => x.name.replace(/ \d+$/, '') === base).map((x) => Number(/ (\d+)$/.exec(x.name)?.[1] ?? 1))) + 1;
      c.tokens.push({ ...structuredClone(t), ...(t.prop ? { x: int(t.x + t.size, 0, c.map.cols - t.size), y: t.y } : freeNear(c, { x: t.x + t.size, y: t.y }, t.size)), id: nanoid(8), name: t.prop ? t.name : `${base} ${n}`, turn: undefined });
      return true;
    }
    case 'tokens/move': {
      d.requireGm();
      const list = c.tokens.filter((t) => a.ids.includes(t.id));
      // El grupo se frena entero en el borde para no deformarse
      let dx = int(a.dx, -200, 200);
      let dy = int(a.dy, -200, 200);
      for (const t of list) {
        dx = Math.min(Math.max(dx, -t.x), c.map.cols - t.size - t.x);
        dy = Math.min(Math.max(dy, -t.y), c.map.rows - t.size - t.y);
      }
      for (const t of list) {
        t.x += dx;
        t.y += dy;
        if (t.turn) delete t.turn.undo;
      }
      return true;
    }
    case 'tokens/bulk': {
      d.requireGm();
      const list = c.tokens.filter((t) => a.ids.includes(t.id));
      const n = int(a.amount, -9999, 9999);
      const cond = String(a.condition ?? '').slice(0, 40);
      if (a.op === 'remove') d.remove(list.map((t) => t.id));
      else if (a.op === 'damage') for (const t of list) !t.prop && d.damage(t, n);
      else if (a.op === 'hide' || a.op === 'show') for (const t of list) t.hidden = a.op === 'hide';
      else if (a.op === 'combat' || a.op === 'nocombat') for (const t of list) !t.prop && (t.inCombat = a.op === 'combat');
      else if (a.op === 'condition' && cond) {
        // Si ya lo tienen todas, se quita
        const all = list.every((t) => t.conditions.includes(cond));
        for (const t of list)
          if (all) {
            t.conditions = t.conditions.filter((x) => x !== cond);
            if (t.condRounds) delete t.condRounds[cond];
          } else addCondition(t, cond);
      }
      return true;
    }

    // ---------- Paredes y puertas ----------
    case 'walls/add': {
      d.requireGm();
      const walls = c.map.walls ?? [];
      const fresh = a.walls.slice(0, 200).flatMap((w) => cleanWall(c, w) ?? []);
      if (walls.length + fresh.length > 1500) return d.fail('Demasiadas paredes en este mapa');
      c.map.walls = [...walls, ...fresh];
      return true;
    }
    case 'walls/update': {
      d.requireGm();
      const flag = (w: Wall, k: 'door' | 'open' | 'locked' | 'secret') => (a.patch[k] === undefined ? w[k] : !!a.patch[k]) || undefined;
      c.map.walls = (c.map.walls ?? []).map((w) => (w.id === a.id ? { ...w, door: flag(w, 'door'), open: flag(w, 'open'), locked: flag(w, 'locked'), secret: flag(w, 'secret'), dc: a.patch.dc === undefined ? w.dc : int(a.patch.dc, 1, 40) } : w));
      return true;
    }
    case 'walls/remove': {
      d.requireGm();
      c.map.walls = (c.map.walls ?? []).filter((w) => w.id !== a.id);
      return true;
    }
    case 'walls/clear': {
      d.requireGm();
      c.map.walls = [];
      return true;
    }
    case 'door/toggle': {
      const w = c.map.walls?.find((x) => x.id === a.id);
      if (!w?.door || (w.secret && !d.gm)) return d.fail('Ahí no hay ninguna puerta');
      if (!d.gm) {
        if (w.locked) return d.fail('Está cerrada con llave: tócala para forzarla o usar una ganzúa');
        if (!c.tokens.some((t) => t.onMap && d.canControl(t) && doorDistance(c, t, w) <= c.map.feetPerCell)) return d.fail('Acerca tu ficha a la puerta para abrirla');
      }
      c.map.walls = c.map.walls!.map((x) => (x === w ? { ...w, open: !w.open || undefined } : x));
      return true;
    }

    // ---------- Mapas ----------
    case 'maps/add': {
      d.requireGm();
      const here = current(c);
      if ((c.maps?.length ?? 0) >= 30) return d.fail('Ya hay demasiados mapas');
      const copy = a.copy ? structuredClone(c.map) : blankMap();
      const props = a.copy ? structuredClone(c.tokens.filter((t) => t.prop)).map((t) => ({ ...t, id: nanoid(8) })) : [];
      const made: SavedMap = {
        id: nanoid(8), name: String(a.name || '').trim().slice(0, 60) || `Mapa ${(c.maps?.length ?? 0) + 2}`, map: { ...copy, explored: [] }, tokens: props,
        combat: { active: false, round: 0, turnTokenId: null, log: [], free: c.combat.free, manual: c.combat.manual },
      };
      c.maps = [...(c.maps ?? []), made];
      // El DM pasa a prepararlo; los jugadores siguen donde estaban
      c.partyMapId ??= here.id;
      swapTo(c, made.id);
      return true;
    }
    case 'maps/switch': {
      d.requireGm();
      const from = c.partyMapId ?? current(c).id;
      if (!swapTo(c, String(a.id))) return d.fail('Ese mapa ya no existe');
      if (!a.bring) {
        c.partyMapId = from === c.mapId ? undefined : from;
        return true;
      }
      c.partyMapId = undefined;
      // Las fichas de los personajes viajan con el grupo
      const origin = c.maps?.find((m) => m.id === from);
      const party = origin?.tokens.filter((t) => t.kind === 'pc') ?? [];
      if (origin) origin.tokens = origin.tokens.filter((t) => t.kind !== 'pc');
      const center = { x: Math.floor(c.map.cols / 2), y: Math.floor(c.map.rows / 2) };
      for (const t of syncPcs(c, party)) {
        const old = c.tokens.find((x) => x.kind === 'pc' && x.refId === t.refId);
        if (old) Object.assign(old, { conditions: t.conditions, condRounds: t.condRounds, deathSaves: t.deathSaves, light: t.light });
        else c.tokens.push({ ...t, ...freeNear(c, center, t.size), turn: undefined, initiative: null });
      }
      if (c.map.sound?.llegar?.length) c.ambience = { tracks: c.map.sound.llegar };
      d.say(`🗺 El grupo llega a: ${c.mapName}.`);
      return true;
    }
    case 'maps/rename': {
      d.requireGm();
      const name = String(a.name).trim().slice(0, 60);
      if (!name) return true;
      if (a.id === current(c).id) c.mapName = name;
      else c.maps = c.maps?.map((m) => (m.id === a.id ? { ...m, name } : m));
      return true;
    }
    case 'maps/remove': {
      d.requireGm();
      if (a.id === current(c).id) return d.fail('Cambia a otro mapa antes de eliminar este');
      if (a.id === c.partyMapId) return d.fail('Los jugadores están en ese mapa');
      c.maps = c.maps?.filter((m) => m.id !== a.id);
      return true;
    }

    // ---------- Encuentros ----------
    case 'encounter/save': {
      d.requireGm();
      const e = {
        id: a.encounter.id || nanoid(8), name: String(a.encounter.name || 'Encuentro').slice(0, 60),
        items: a.encounter.items.slice(0, 30).map((i) => ({ monsterId: String(i.monsterId), count: int(i.count, 1, 20), hidden: i.hidden || undefined })),
      };
      if (!e.items.length) return d.fail('Añade al menos una criatura');
      const list = c.encounters ?? [];
      c.encounters = list.some((x) => x.id === e.id) ? list.map((x) => (x.id === e.id ? e : x)) : [...list, e].slice(-100);
      return true;
    }
    case 'encounter/remove': {
      d.requireGm();
      c.encounters = c.encounters?.filter((x) => x.id !== a.id);
      return true;
    }
    case 'encounter/place': {
      d.requireGm();
      const e = c.encounters?.find((x) => x.id === a.id);
      if (!e) return d.fail('Ese encuentro ya no existe');
      const at = { x: int(a.x ?? c.map.cols * 0.75, 0, c.map.cols - 1), y: int(a.y ?? c.map.rows / 2, 0, c.map.rows - 1) };
      for (const i of e.items) d.addMonster(i.monsterId, i.count, !!i.hidden, at);
      return true;
    }

    // ---------- Botín ----------
    case 'loot/add':
    case 'loot/remove':
    case 'loot/update': {
      d.requireGm();
      const loot = (c.loot ??= { items: [], coins: cleanCoins(undefined), shown: false });
      if (a.type === 'loot/add') loot.items = addItem(loot.items, cleanItem(a.item, nanoid(8))).slice(0, 200);
      else if (a.type === 'loot/remove') loot.items = loot.items.filter((x) => x.id !== a.id);
      else {
        if (a.coins) loot.coins = cleanCoins(a.coins);
        if (a.shown !== undefined) {
          if (a.shown && !loot.shown) d.say('💰 Hay botín para repartir (pestaña Botín).');
          loot.shown = !!a.shown;
        }
      }
      return true;
    }
    case 'loot/take':
    case 'item/give': {
      const to = c.characters.find((x) => x.id === (a.type === 'loot/take' ? a.characterId : a.to));
      if (!to) return d.fail('Personaje no encontrado');
      const from = a.type === 'item/give' ? c.characters.find((x) => x.id === a.from) : undefined;
      if (a.type === 'loot/take') {
        if (!d.gm && (!c.loot?.shown || !d.ownsCharacter(to.id))) return d.fail('No puedes tomar eso');
      } else if (!from || !d.ownsCharacter(from.id) || from === to) return d.fail('No es tu personaje');
      const list = from ? (from.items ?? []) : (c.loot?.items ?? []);
      const it = list.find((x) => x.id === a.id);
      if (!it) return d.fail('Ese objeto ya no está');
      const n = Math.min(it.qty, Math.max(1, int(a.qty ?? it.qty, 1, 99999)));
      const rest = list.flatMap((x) => (x !== it ? [x] : it.qty > n ? [{ ...it, qty: it.qty - n }] : []));
      if (from) Object.assign(from, { items: rest, updatedAt: Date.now() });
      else c.loot!.items = rest;
      to.items = addItem(to.items ?? [], { ...it, id: nanoid(8), qty: n });
      to.updatedAt = Date.now();
      d.say(from ? `🎒 ${from.name} le da ${n > 1 ? `${n} × ` : ''}${it.name} a ${to.name}.` : `🎒 ${to.name} se queda con ${n > 1 ? `${n} × ` : ''}${it.name}.`);
      return true;
    }
    case 'loot/split': {
      d.requireGm();
      const who = c.characters.filter((x) => a.characterIds.includes(x.id));
      const coins = c.loot?.coins;
      if (!who.length || !coins) return d.fail('Elige entre quiénes se reparte');
      const left = { ...coins };
      const share = cleanCoins(undefined);
      for (const { id } of COINS) {
        share[id] = Math.floor(coins[id] / who.length);
        left[id] = coins[id] % who.length;
      }
      const text = COINS.filter(({ id }) => share[id]).map(({ id, short }) => `${share[id]} ${short}`).join(', ');
      if (!text) return d.fail('No hay monedas suficientes para repartir');
      for (const ch of who) {
        const own = cleanCoins(ch.coins);
        for (const { id } of COINS) own[id] += share[id];
        ch.coins = own;
        ch.updatedAt = Date.now();
      }
      c.loot!.coins = left;
      d.say(`💰 Reparto: ${text} para ${who.map((x) => x.name).join(', ')}.`);
      return true;
    }

    // ---------- Ambiente ----------
    case 'sound/set': {
      d.requireGm();
      c.ambience = { tracks: cleanTracks(a.tracks) };
      return true;
    }
    case 'sound/scene': {
      d.requireGm();
      if (a.when !== 'llegar' && a.when !== 'combate') return d.fail('Momento desconocido');
      const tracks = cleanTracks(a.tracks);
      const { [a.when]: _, ...rest } = c.map.sound ?? {};
      c.map.sound = tracks.length ? { ...rest, [a.when]: tracks } : rest;
      return true;
    }
    case 'sound/add': {
      d.requireGm();
      if (!/^\/uploads\/[\w-]+\.(mp3|ogg|m4a|wav)$/.test(a.url)) return d.fail('Ese archivo de audio no sirve');
      c.sounds = [...(c.sounds ?? []), { id: nanoid(8), name: String(a.name || 'Música').slice(0, 60), url: a.url }].slice(-40);
      return true;
    }
    case 'sound/remove': {
      d.requireGm();
      c.sounds = c.sounds?.filter((s) => s.id !== a.id);
      const without = (list?: Ambience['tracks']) => list?.filter((t) => t.id !== a.id);
      if (c.ambience) c.ambience = { tracks: without(c.ambience.tracks)!, before: without(c.ambience.before) };
      for (const map of [c.map, ...(c.maps ?? []).map((m) => m.map)]) if (map.sound) map.sound = { llegar: without(map.sound.llegar), combate: without(map.sound.combate) };
      return true;
    }
    default:
      return false;
  }
}
