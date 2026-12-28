// Qué suena en la mesa: golpes, conjuros por elemento, curas, puertas y trampas.
import { useEffect, useRef } from 'react';
import type { CampaignView, SpellFx } from '../../shared/types.ts';
import type { LivePop } from './useCampaign.ts';
import { playSfx, type Sfx } from './sfx.ts';

const ELEMENT: Record<string, Sfx> = {
  fuego: 'fuego', frío: 'hielo', relámpago: 'rayo', trueno: 'trueno', ácido: 'acido', veneno: 'acido',
  necrótico: 'sombra', psíquico: 'sombra', radiante: 'luz', fuerza: 'arcano', invocar: 'invocar', elemental: 'arcano',
};
const WEAPON: Record<string, Sfx> = { cortante: 'espada', perforante: 'espada', contundente: 'golpe' };

/** El sonido que le toca a un efecto del mapa. */
export function fxSound(f: SpellFx): Sfx {
  if (f.by === 'Trampa') return 'trampa';
  if (f.kind === 'tajo') return 'tajo';
  const type = f.type ?? '';
  if (ELEMENT[type]) return ELEMENT[type];
  if (WEAPON[type] || (f.quiet && f.kind === 'proyectil')) return f.kind === 'proyectil' ? 'flecha' : 'golpe';
  return f.kind === 'aura' ? 'luz' : 'arcano';
}

const POP: Partial<Record<LivePop['kind'], Sfx>> = { critico: 'critico', dano: 'golpe', cura: 'cura', falla: 'falla' };

/** Hace sonar lo que va pasando. `on` es el mismo interruptor que el de los dados. */
export function useTableSounds(state: CampaignView | null, fx: (SpellFx & { id: string })[], pops: LivePop[], on: boolean) {
  const heard = useRef(new Set<string | number>());
  const once = (key: string | number) => !heard.current.has(key) && !!heard.current.add(key);
  useEffect(() => {
    for (const f of fx) if (once(f.id) && on) playSfx(fxSound(f));
  }, [fx]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // Un área que daña a ocho suena una sola vez por tipo de resultado
    const fresh = pops.filter((p) => once(p.key));
    if (!on) return;
    const kinds = new Set(fresh.map((p) => POP[p.kind]));
    if (kinds.has('critico')) kinds.delete('golpe');
    for (const k of kinds) if (k) playSfx(k, 0.16);
  }, [pops]); // eslint-disable-line react-hooks/exhaustive-deps

  // Puertas: se comparan con lo último que se vio de este mismo mapa
  const before = useRef<{ map: string; doors: Map<string, boolean> } | null>(null);
  const map = state?.map;
  useEffect(() => {
    if (!map || !state) return;
    const now = { map: state.mapId ?? '', doors: new Map((map.walls ?? []).filter((w) => w.door).map((w) => [w.id, !!w.open] as const)) };
    const old = before.current;
    before.current = now;
    if (!old || old.map !== now.map || !on) return;
    const moved = [...now.doors].find(([id, open]) => old.doors.has(id) && old.doors.get(id) !== open);
    if (moved) playSfx(moved[1] ? 'abrir' : 'cerrar');
  }, [map, on]); // eslint-disable-line react-hooks/exhaustive-deps
}
