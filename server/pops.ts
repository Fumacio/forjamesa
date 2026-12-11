// Resultados que flotan sobre las fichas al aplicar una acción. Se vacían antes de cada una.
import type { Pop, Token } from '../shared/types.ts';

let list: (Pop & { secret?: boolean })[] = [];
export const resetPops = () => void (list = []);
export const takePops = () => list;
export function pop(t: Pick<Token, 'id' | 'hidden'>, kind: Pop['kind'], text: string, secret = false) {
  list.push({ id: t.id, kind, text, secret: secret || t.hidden || undefined });
}
