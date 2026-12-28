// Compara lo que ve cada conexión con lo último que se le mandó. Guarda resúmenes, no copias del estado.
import { createHash } from 'node:crypto';
import { DEEP, isList, type ListPatch, type ObjPatch, type Patch } from '../shared/patch.ts';

interface ListPrint {
  ids: string[];
  sums: Map<string, string>;
}
type Print = Map<string, string | ListPrint | { keys: Print }>;

/** Resumen de un valor. `memo` evita repetir el cálculo de lo que comparten varios jugadores en un mismo envío. */
export type Memo = Map<object, string>;
function sum(v: unknown, memo: Memo): string {
  if (!v || typeof v !== 'object') return JSON.stringify(v);
  let s = memo.get(v);
  if (!s) memo.set(v, (s = createHash('md5').update(JSON.stringify(v)).digest('base64')));
  return s;
}

const listPrint = (v: { id: string }[], memo: Memo): ListPrint => ({ ids: v.map((x) => x.id), sums: new Map(v.map((x) => [x.id, sum(x, memo)])) });

function diffList(old: ListPrint, now: ListPrint, v: { id: string }[]): ListPatch | null {
  const items = v.filter((x) => old.sums.get(x.id) !== now.sums.get(x.id));
  if (now.ids.length === old.ids.length && now.ids.every((id, i) => id === old.ids[i])) return items.length ? { items } : null;
  // ¿Alcanza con quitar del principio y agregar al final?
  const cut = old.ids.indexOf(now.ids[0]);
  if (cut >= 0) {
    const kept = old.ids.slice(cut);
    if (kept.length <= now.ids.length && kept.every((id, i) => id === now.ids[i]) && now.ids.slice(kept.length).every((id) => !old.sums.has(id))) return { ...(cut && { cut }), items };
  }
  return { ids: now.ids, items };
}

function diffObj(old: Print, view: Record<string, unknown>, memo: Memo): { patch: ObjPatch | null; print: Print } {
  const print: Print = new Map();
  const patch: ObjPatch = {};
  for (const [k, v] of Object.entries(view)) {
    if (v === undefined) continue;
    const was = old.get(k);
    if (DEEP.has(k) && v && typeof v === 'object') {
      const keys = was && typeof was === 'object' && 'keys' in was ? was.keys : null;
      const r = diffObj(keys ?? new Map(), v as Record<string, unknown>, memo);
      print.set(k, { keys: r.print });
      if (!keys) (patch.set ??= {})[k] = v;
      else if (r.patch) (patch.in ??= {})[k] = r.patch;
    } else if (isList(v)) {
      const now = listPrint(v, memo);
      print.set(k, now);
      if (was && typeof was === 'object' && 'ids' in was) {
        const l = diffList(was, now, v);
        if (l) (patch.lists ??= {})[k] = l;
      } else (patch.set ??= {})[k] = v;
    } else {
      const now = sum(v, memo);
      print.set(k, now);
      if (was !== now) (patch.set ??= {})[k] = v;
    }
  }
  const gone = [...old.keys()].filter((k) => !print.has(k));
  if (gone.length) patch.gone = gone;
  return { patch: Object.keys(patch).length ? patch : null, print };
}

/** Lo último que recibió una conexión. */
export class Sent {
  private print: Print | null = null;
  private seq = 0;

  /** `full`: primer envío (o repetido a pedido); `patch`: los cambios; null: no cambió nada. */
  next(view: object, memo: Memo): { full: true; seq: number } | { patch: Patch } | null {
    const first = !this.print;
    const { patch, print } = diffObj(this.print ?? new Map(), view as Record<string, unknown>, memo);
    this.print = print;
    if (first) return { full: true, seq: this.seq };
    return patch && { patch: { seq: ++this.seq, ...patch } };
  }
  reset() {
    this.print = null;
  }
}
