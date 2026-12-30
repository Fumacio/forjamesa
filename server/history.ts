// Deshacer y rehacer del DM: guarda cómo estaba la mesa antes de cada cambio (solo en memoria).
import type { Action, Campaign } from '../shared/types.ts';

// El chat, el diario y la música no se deshacen: se conserva siempre lo actual
const KEEP = ['id', 'name', 'description', 'joinCode', 'createdAt', 'updatedAt', 'journal', 'chat', 'sounds', 'ambience'] as const;
const IGNORED = /^(chat|journal|sound|history|campaign)\/|^character\/fav$/;
const JOINED = new Set(['character/upsert', 'monster/upsert', 'token/update', 'terrain/paint', 'fog/paint', 'map/update', 'walls/add', 'encounter/save', 'loot/update']);
const LIMIT = 30;

interface Step {
  label: string;
  key: string;
  at: number;
  data: string;
}
const stacks = new Map<string, { undo: Step[]; redo: Step[] }>();
const of = (id: string) => stacks.get(id) ?? stacks.set(id, { undo: [], redo: [] }).get(id)!;

const snapshot = (c: Campaign) => {
  const copy: Partial<Campaign> = { ...c };
  for (const k of KEEP) delete copy[k];
  delete copy.pending;
  return JSON.stringify(copy);
};
function load(c: Campaign, data: string) {
  const { mapId, map: { sound } } = c;
  const favs = new Map(c.characters.map((x) => [x.id, x.favs]));
  const kept = Object.fromEntries(KEEP.map((k) => [k, c[k]]));
  for (const k of Object.keys(c)) delete (c as unknown as Record<string, unknown>)[k];
  Object.assign(c, JSON.parse(data), kept);
  if (c.mapId === mapId) c.map.sound = sound;
  for (const x of c.characters) if (favs.has(x.id)) x.favs = favs.get(x.id); // los favoritos son de cada jugador
}

function describe(c: Campaign, a: Action): string {
  if (a.type === 'reaction/answer') return c.pending ? describe(c, c.pending.action) : 'reacción';
  const token = 'id' in a ? c.tokens.find((t) => t.id === a.id)?.name : 'tokenId' in a ? c.tokens.find((t) => t.id === a.tokenId)?.name : undefined;
  const who = token ?? ('characterId' in a ? c.characters.find((x) => x.id === a.characterId)?.name : undefined);
  const of = who ? ` de ${who}` : '';
  switch (a.type) {
    case 'token/damage': return `${a.amount < 0 ? 'curación' : 'daño'}${of}`;
    case 'token/move': return `movimiento${of}`;
    case 'token/update': return `cambio${of}`;
    case 'token/remove': return `quitar ${who ?? 'ficha'}`;
    case 'token/duplicate': return `duplicar ${who ?? 'ficha'}`;
    case 'token/addCharacter': return `poner ${who ?? 'personaje'}`;
    case 'token/addMonster': case 'token/addCustom': case 'token/addProp': return 'añadir ficha';
    case 'tokens/move': return 'movimiento del grupo';
    case 'tokens/bulk': return 'cambio a varias fichas';
    case 'turn/attack': return `ataque${of}`;
    case 'turn/act': case 'turn/spend': case 'turn/undoMove': return `acción${of}`;
    case 'feature/use': case 'resource/set': return `rasgo${of}`;
    case 'spell/cast': case 'spell/slot': return `conjuro${of}`;
    case 'effect/use': case 'effect/end': return 'conjuro activo';
    case 'character/rest': return `descanso${of}`;
    case 'character/upsert': return `ficha de ${a.character.name}`;
    case 'character/delete': return `eliminar a ${c.characters.find((x) => x.id === a.id)?.name ?? 'un personaje'}`;
    case 'monster/upsert': case 'monster/delete': return 'cambio en el bestiario';
    case 'combat/next': case 'combat/prev': return 'cambio de turno';
    case 'combat/start': return 'empezar el combate';
    case 'combat/end': return 'terminar el combate';
    case 'combat/clearDefeated': return 'quitar caídos';
    case 'combat/rollInitiative': return 'iniciativa';
    case 'terrain/paint': case 'terrain/clear': return 'terreno';
    case 'fog/paint': case 'fog/all': return 'niebla';
    case 'map/clear': return 'vaciar el mapa';
    case 'scene/apply': return 'cargar la escena';
    case 'props/clear': return 'quitar el atrezo';
    case 'walls/add': case 'walls/update': case 'walls/remove': case 'walls/clear': return 'paredes';
    case 'door/toggle': case 'door/force': return 'puerta';
    case 'traps/add': case 'traps/update': case 'traps/remove': case 'trap/trigger': case 'trap/disarm': return 'trampa';
    case 'fog/room': return 'niebla';
    case 'maps/switch': return 'cambio de mapa';
    case 'maps/add': return 'mapa nuevo';
    case 'maps/remove': return 'eliminar un mapa';
    case 'encounter/place': return 'colocar el encuentro';
    case 'encounter/save': case 'encounter/remove': return 'encuentros';
    case 'loot/add': case 'loot/remove': case 'loot/take': case 'loot/split': case 'loot/update': case 'item/give': return 'botín';
    default: return 'último cambio';
  }
}

/** Guarda el estado previo; la función que devuelve lo deja en la pila si la acción llegó a hacerse. */
export function remember(c: Campaign, a: Action, by: string): () => void {
  if (IGNORED.test(a.type)) return () => {};
  const data = snapshot(c);
  const label = describe(c, a);
  return () => {
    const s = of(c.id);
    const now = Date.now();
    const id = 'id' in a ? a.id : a.type === 'character/upsert' ? a.character.id : '';
    const key = JOINED.has(a.type) ? `${by}|${a.type}|${id}` : '';
    const last = s.undo[s.undo.length - 1];
    s.redo = [];
    // Escribir en una ficha o pintar de un trazo cuenta como un solo paso
    if (key && last?.key === key && now - last.at < 1500) {
      last.at = now;
      return;
    }
    s.undo.push({ label, key, at: now, data });
    if (s.undo.length > LIMIT) s.undo.shift();
  };
}

/** Deshace o rehace un paso. Devuelve qué fue, o null si no había nada. */
export function travel(c: Campaign, dir: 'undo' | 'redo'): string | null {
  const s = of(c.id);
  const step = s[dir].pop();
  if (!step) return null;
  s[dir === 'undo' ? 'redo' : 'undo'].push({ ...step, key: '', data: snapshot(c) });
  load(c, step.data);
  return step.label;
}

export const historyOf = (id: string) => {
  const s = stacks.get(id);
  return { undo: s?.undo[s.undo.length - 1]?.label, redo: s?.redo[s.redo.length - 1]?.label };
};
export const forgetHistory = (id: string) => void stacks.delete(id);
