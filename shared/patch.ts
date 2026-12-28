// Cambios de la mesa: tras el primer estado completo solo viaja lo que cambió.
// Lo que no cambia conserva su identidad, así la pantalla no redibuja lo que sigue igual.

type Obj = Record<string, unknown>;
export interface Item {
  id: string;
}
export interface ListPatch {
  cut?: number; // cuántos se van del principio (el chat viejo)
  ids?: string[]; // orden completo; solo si no alcanza con quitar del principio y agregar al final
  items: Item[]; // nuevos o cambiados
}
export interface ObjPatch {
  set?: Obj;
  gone?: string[];
  lists?: Record<string, ListPatch>;
  in?: Record<string, ObjPatch>; // objetos que se comparan por dentro
}
export interface Patch extends ObjPatch {
  seq: number;
}

/** Objetos grandes en los que suele cambiar una sola parte. */
export const DEEP = new Set(['map']);

export const isList = (v: unknown): v is Item[] =>
  Array.isArray(v) && v.length > 0 && v.every((x) => x && typeof x === 'object' && typeof (x as Item).id === 'string') && new Set(v.map((x) => (x as Item).id)).size === v.length;

function applyList(old: unknown, p: ListPatch): Item[] | null {
  if (!Array.isArray(old)) return null;
  const fresh = new Map(p.items.map((x) => [x.id, x]));
  if (p.ids) {
    const had = new Map((old as Item[]).map((x) => [x.id, x]));
    const next = p.ids.map((id) => fresh.get(id) ?? had.get(id));
    return next.every(Boolean) ? (next as Item[]) : null;
  }
  const kept = (old as Item[]).slice(p.cut ?? 0).map((x) => {
    const n = fresh.get(x.id);
    fresh.delete(x.id);
    return n ?? x;
  });
  return [...kept, ...fresh.values()];
}

/** Aplica los cambios sin tocar el estado anterior. null = no encajan y hay que pedir el estado entero. */
export function applyPatch<T extends object>(state: T, p: ObjPatch): T | null {
  const next: Obj = { ...(state as Obj), ...p.set };
  for (const k of p.gone ?? []) delete next[k];
  for (const [k, l] of Object.entries(p.lists ?? {})) {
    const list = applyList((state as Obj)[k], l);
    if (!list) return null;
    next[k] = list;
  }
  for (const [k, sub] of Object.entries(p.in ?? {})) {
    const cur = (state as Obj)[k];
    const inner = cur && typeof cur === 'object' ? applyPatch(cur, sub) : null;
    if (!inner) return null;
    next[k] = inner;
  }
  return next as T;
}
