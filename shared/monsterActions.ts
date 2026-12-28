// Lo que dice el texto de una acción de monstruo, en datos: costo, recarga, salvación, daño, área y estado.
import type { Ability, MonsterAction } from './types.ts';
import type { Area } from './areas.ts';
import type { Cost } from './turns.ts';

export interface MoveInfo {
  cost: Cost;
  legend: number; // acciones legendarias que gasta (0 = no es legendaria)
  recharge?: number; // vuelve con este número o más en 1d6
  uses?: number; // veces por día
  dice: string;
  type: string;
  save?: { ability: Ability; dc: number; half: boolean; again: boolean };
  condition?: string;
  rounds?: number;
  heal?: string;
  area?: Area;
  range: number; // pies
  many: boolean;
}

const ABILITY: [RegExp, Ability][] = [[/^fu/, 'str'], [/^de/, 'dex'], [/^co/, 'con'], [/^in/, 'int'], [/^sa/, 'wis'], [/^ca/, 'cha']];
const CONDITIONS: [RegExp, string][] = [
  [/paralizad/, 'Paralizado'], [/petrificad/, 'Petrificado'], [/inconscient/, 'Inconsciente'], [/aturdid/, 'Aturdido'], [/asustad/, 'Asustado'], [/hechizad/, 'Hechizado'],
  [/envenenad/, 'Envenenado'], [/cegad/, 'Cegado'], [/derribad/, 'Derribado'], [/apresad|restringid/, 'Apresado'], [/agarrad/, 'Agarrado'], [/ensordecid/, 'Ensordecido'],
  [/velocidad se reducira a la mitad/, 'Ralentizado'],
];
export const TYPES = /(contundente|cortante|perforante|fuego|fr[ií]o|rel[aá]mpago|trueno|[aá]cido|veneno|necr[oó]tico|radiante|ps[ií]quico|fuerza)/i;
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const feet = (n: string, u = 'm') => (/^m/.test(u) ? Math.round(Number(n.replace(',', '.')) / 1.5) * 5 : Number(n));

const memo = new WeakMap<MonsterAction, MoveInfo>();
export function readAction(a: MonsterAction): MoveInfo {
  const old = memo.get(a);
  if (old) return old;
  const name = plain(a.name);
  const text = plain(a.text);
  const legend = /legendaria/.test(name) ? Number(/(\d) acciones/.exec(name)?.[1] ?? 1) : 0;
  const re = /(\d)\s*[–-]\s*6\)|recarga (6)/.exec(name);
  const s = /salvacion (?:de )?(fuerza|fue|destreza|des|constitucion|con|inteligencia|int|sabiduria|sab|carisma|car)\b(?:[^.]{0,20}?cd (\d+))?/.exec(text);
  const dc = Number(s?.[2] ?? /cd (\d+)/.exec(text)?.[1] ?? 0);
  // El estado que sigue a la salvación, no los que se nombran más adelante
  const after = s ? text.slice(s.index, s.index + 260) : '';
  const condition = CONDITIONS.map(([r, n]) => [after.search(r), n] as const).filter(([i]) => i >= 0).sort((x, y) => x[0] - y[0])[0]?.[1];
  const size = (r: RegExp) => {
    const m = r.exec(text);
    return m ? feet(m[1], m[2]) : 0;
  };
  const cone = size(/cono de (\d+(?:[.,]\d+)?) ?(m|pies)/);
  const line = size(/linea de (\d+(?:[.,]\d+)?) ?(m|pies)/);
  const near = size(/a (\d+(?:[.,]\d+)?) ?(m|pies) o menos/) || size(/alcance (?:de )?(\d+(?:[.,]\d+)?) ?(m|pies)/);
  const all = /(todas las|cada) criatura/.test(text);
  const heal = /recupera[^.]*?\((\d+d\d+(?: ?[+-] ?\d+)?)\)[^.]*?puntos de golpe/.exec(text)?.[1].replace(/ /g, '');
  const area: Area | undefined = !s && !a.damage ? undefined
    : cone ? { shape: 'cono', feet: cone, from: 'yo' } : line ? { shape: 'linea', feet: line, from: 'yo' }
    : all && near ? { shape: 'circulo', feet: near, from: 'yo' } : undefined;
  const info: MoveInfo = {
    cost: legend ? 'libre' : /reaccion\b/.test(name) ? 'reaccion' : /^.{0,40}accion adicional/.test(text) || /accion adicional/.test(name) ? 'adicional' : 'accion',
    legend,
    recharge: re ? Number(re[1] ?? re[2]) : undefined,
    uses: Number(/(\d+)\/dia/.exec(name)?.[1] ?? 0) || undefined,
    dice: a.damage ?? '',
    type: (TYPES.exec(a.text) ?? TYPES.exec(a.name))?.[1].toLowerCase() ?? '',
    save: s && dc ? { ability: ABILITY.find(([r]) => r.test(s[1]))![1], dc, half: /mitad/.test(text), again: /repetir la tirada/.test(text) } : undefined,
    condition,
    rounds: condition && condition !== 'Derribado' && condition !== 'Agarrado' ? (/siguiente turno|proximo turno/.test(after) ? 1 : /1 minuto/.test(text) ? 10 : undefined) : undefined,
    heal,
    area,
    range: area ? area.feet : near || 5,
    many: !!area || all,
  };
  memo.set(a, info);
  return info;
}

export const isMultiattack = (a: Pick<MonsterAction, 'name'>) => /multiataque|ataque m[uú]ltiple/i.test(a.name);
