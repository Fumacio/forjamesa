// Trampas del mapa: modelos listos para colocar y las cuentas que comparten la mesa y el servidor.
import type { MapState, Token, Trap } from './types.ts';

type Model = Omit<Trap, 'id' | 'x' | 'y'>;
export const TRAP_MODELS: Model[] = [
  { name: 'Foso', size: 2, spot: 15, disarm: 15, save: 'dex', dc: 13, damage: '2d6', damageType: 'contundente', onSave: 'nada', condition: 'Derribado' },
  { name: 'Dardos venenosos', size: 1, spot: 15, disarm: 15, save: 'con', dc: 15, damage: '2d10', damageType: 'veneno', onSave: 'mitad' },
  { name: 'Flechas ocultas', size: 1, spot: 14, disarm: 13, atk: 7, damage: '2d8', damageType: 'perforante' },
  { name: 'Red', size: 2, spot: 10, disarm: 10, save: 'dex', dc: 12, condition: 'Apresado' },
  { name: 'Glifo de fuego', size: 1, burst: 10, spot: 15, disarm: 15, save: 'dex', dc: 14, damage: '4d6', damageType: 'fuego', onSave: 'mitad' },
  { name: 'Gas venenoso', size: 1, burst: 15, spot: 14, disarm: 14, save: 'con', dc: 13, damage: '1d10', damageType: 'veneno', onSave: 'mitad', condition: 'Envenenado', rounds: 10 },
  { name: 'Cuchillas', size: 1, spot: 13, disarm: 15, atk: 9, damage: '3d8', damageType: 'cortante', again: true },
  { name: 'Descarga eléctrica', size: 2, spot: 16, disarm: 17, save: 'dex', dc: 15, damage: '4d8', damageType: 'relámpago', onSave: 'mitad', again: true },
  { name: 'Alarma', size: 1, spot: 13, disarm: 12, note: 'Un ruido fuerte avisa a todo el lugar.' },
];

export const onTrap = (x: Pick<Trap, 'x' | 'y' | 'size'>, t: Pick<Token, 'x' | 'y' | 'size'>) => t.x < x.x + x.size && x.x < t.x + t.size && t.y < x.y + x.size && x.y < t.y + t.size;

/** Lo que hace la trampa, en una línea. */
export function trapText(x: Trap | Model): string {
  const how = x.atk !== undefined ? `ataque +${x.atk}` : x.save ? `salvación CD ${x.dc}` : '';
  return [how, x.damage && `${x.damage} ${x.damageType ?? ''}`.trim(), x.condition?.toLowerCase(), x.burst && `${x.burst} pies a la redonda`, x.note].filter(Boolean).join(' · ');
}

/** Pies de luz brillante que da una ficha: la suya o la del objeto (antorcha, vela…). */
const PROP_LIGHT: Record<string, number> = { antorcha: 20, hoguera: 20, farol: 30, vela: 5, 'calavera-vela': 5 };
export const lightOf = (t: Pick<Token, 'light' | 'prop'>) => t.light ?? (t.prop ? (PROP_LIGHT[t.prop] ?? 0) : 0);
export const isLamp = (t: Pick<Token, 'prop'>) => !!t.prop && t.prop in PROP_LIGHT;

/** Casillas de la misma sala: todo lo que se alcanza sin cruzar paredes ni puertas cerradas. */
export function roomCells(map: Pick<MapState, 'cols' | 'rows' | 'walls'>, x: number, y: number, blocked: (ax: number, ay: number, bx: number, by: number) => boolean): string[] {
  const out = new Set([`${x},${y}`]);
  const queue: [number, number][] = [[x, y]];
  while (queue.length) {
    const [cx, cy] = queue.shift()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [nx, ny] = [cx + dx, cy + dy];
      if (nx < 0 || ny < 0 || nx >= map.cols || ny >= map.rows || out.has(`${nx},${ny}`) || blocked(cx + 0.5, cy + 0.5, nx + 0.5, ny + 0.5)) continue;
      out.add(`${nx},${ny}`);
      queue.push([nx, ny]);
    }
  }
  return [...out];
}
