// Inventario, monedas y carga.
import type { Character, Coins, Item } from './types.ts';

export const COINS: { id: keyof Coins; name: string; short: string; value: number }[] = [
  { id: 'platino', name: 'Platino', short: 'ppt', value: 1000 },
  { id: 'oro', name: 'Oro', short: 'po', value: 100 },
  { id: 'electro', name: 'Electro', short: 'pe', value: 50 },
  { id: 'plata', name: 'Plata', short: 'pp', value: 10 },
  { id: 'cobre', name: 'Cobre', short: 'pc', value: 1 },
];

const num = (v: unknown, max: number) => Math.max(0, Math.min(max, Number(v) || 0));
export const cleanCoins = (c: Partial<Coins> | undefined): Coins => Object.fromEntries(COINS.map(({ id }) => [id, Math.floor(num(c?.[id], 1e7))])) as unknown as Coins;
export const cleanItem = (i: Partial<Item>, id: string): Item => ({
  id, name: String(i.name || 'Objeto').slice(0, 80), qty: Math.max(1, Math.floor(num(i.qty ?? 1, 99999))), weight: Math.round(num(i.weight, 9999) * 100) / 100,
  note: i.note ? String(i.note).slice(0, 400) : undefined,
});

/** Suma un objeto a una lista, juntándolo con otro igual. */
export function addItem(list: Item[], item: Item): Item[] {
  const same = list.find((x) => x.name.toLowerCase() === item.name.toLowerCase() && x.weight === item.weight && (x.note ?? '') === (item.note ?? ''));
  return same ? list.map((x) => (x === same ? { ...x, qty: x.qty + item.qty } : x)) : [...list, item];
}

/** Kilos que lleva (50 monedas pesan medio kilo) y los que puede llevar: 7,5 por punto de Fuerza. */
export function loadOf(ch: Pick<Character, 'items' | 'coins' | 'abilities'>): { kg: number; max: number } {
  const coins = COINS.reduce((n, { id }) => n + (ch.coins?.[id] ?? 0), 0);
  const kg = (ch.items ?? []).reduce((n, i) => n + i.qty * i.weight, 0) + coins * 0.01;
  return { kg: Math.round(kg * 10) / 10, max: ch.abilities.str * 7.5 };
}

/** Objetos frecuentes, con su peso en kilos. */
export const COMMON_ITEMS: [name: string, weight: number][] = [
  ['Poción de curación', 0.25], ['Antorcha', 0.5], ['Cuerda de cáñamo (15 m)', 5], ['Raciones (1 día)', 1], ['Odre', 2.5], ['Saco de dormir', 3.5],
  ['Mochila', 2.5], ['Farol con capucha', 1], ['Aceite (frasco)', 0.5], ['Herramientas de ladrón', 0.5], ['Kit de sanador', 1.5], ['Símbolo sagrado', 0.5],
  ['Flechas (20)', 0.5], ['Virotes (20)', 0.75], ['Daga', 0.5], ['Espada corta', 1], ['Espada larga', 1.5], ['Hacha de mano', 1], ['Arco corto', 1], ['Arco largo', 1],
  ['Escudo', 3], ['Cota de malla', 27.5], ['Armadura de cuero', 5], ['Palanca', 2.5], ['Pergamino de conjuro', 0], ['Gema', 0],
];
