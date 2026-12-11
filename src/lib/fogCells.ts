// Qué tan oscura se ve cada casilla para este usuario: niebla puesta a mano más lo que ven los personajes.
import type { MapState } from '../../shared/types.ts';

export type Dark = 0 | 1 | 2; // a la vista, recordada (o fuera de la vista del grupo, para el DM), desconocida
export interface FogStroke {
  cells: Set<string>;
  reveal: boolean;
}
export const hasFog = (map: MapState) => map.fogEnabled || !!map.vision;

export function darkness(map: MapState, seen: string[] | undefined, isGm: boolean): (key: string, stroke?: FogStroke | null) => Dark {
  const revealed = map.fogEnabled ? new Set(map.revealed) : null;
  const sight = map.vision ? new Set(seen) : null;
  const known = sight && !isGm ? new Set(map.explored) : null;
  return (k, stroke) => {
    if (revealed && !(stroke?.cells.has(k) ? stroke.reveal : revealed.has(k))) return 2;
    if (!sight || sight.has(k)) return 0;
    return !known || known.has(k) ? 1 : 2;
  };
}
