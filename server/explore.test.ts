import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, newCampaign, viewFor } from './reducer.ts';
import type { Action, Character, Token, Trap } from '../shared/types.ts';
import { defaultAbilities } from '../shared/rules.ts';
import { dimCells, visibleCells } from '../shared/vision.ts';

const gm = { name: 'DM', isGm: true };
const ana = { name: 'Ana', isGm: false };
const pit: Omit<Trap, 'id'> = { name: 'Foso', x: 8, y: 5, size: 1, spot: 15, disarm: 15, save: 'dex', dc: 13, damage: '2d6', damageType: 'contundente', condition: 'Derribado' };

function table(over: Partial<Character> = {}) {
  const c = newCampaign('Explorar', '');
  const box = { dice: (n: number) => Math.min(n, 5) };
  const go = (a: Action, who = gm) => applyAction(c, a, who, (n) => box.dice(n));
  go({ type: 'character/upsert', character: {
    id: '', name: 'Lía', player: 'Ana', race: 'Humano', className: 'Pícaro', level: 5, ac: 14, maxHp: 40, hp: 40, tempHp: 0, speed: 30, abilities: { ...defaultAbilities(), dex: 16 }, saveProficiencies: [],
    attacks: [], color: '#5fa8ff', imageUrl: '', notes: '', updatedAt: 0, ...over } as Character });
  go({ type: 'token/addCharacter', characterId: c.characters[0].id });
  const lia = () => c.tokens.find((t) => t.kind === 'pc') as Token;
  Object.assign(lia(), { x: 5, y: 5 });
  const said = (re: RegExp) => c.chat.some((m) => re.test(m.text));
  return { c, box, go, lia, said, walk: (x: number, y = 5) => go({ type: 'token/move', id: lia().id, x, y }, ana) };
}

test('una trampa oculta frena a quien la pisa, hace daño y queda a la vista', () => {
  const { c, go, lia, walk } = table();
  go({ type: 'traps/add', trap: pit });
  assert.equal(viewFor(c, ana, []).map.traps!.length, 0);
  walk(12);
  assert.deepEqual([lia().x, lia().hp], [8, 30]); // 5 + 3 = 8 contra CD 13
  assert.ok(lia().conditions.includes('Derribado'));
  const [seen] = viewFor(c, ana, []).map.traps!;
  assert.deepEqual([seen.spent, seen.damage, seen.spot], [true, undefined, 0]);
  walk(5);
  walk(12);
  assert.equal(lia().x, 12); // ya saltó
});

test('la Percepción pasiva la descubre antes de pisarla, y se puede desactivar', () => {
  const { c, go, lia, box, walk, said } = table({ skills: { percepcion: 1 }, abilities: { ...defaultAbilities(), wis: 14, dex: 16 } });
  go({ type: 'traps/add', trap: pit });
  walk(12);
  assert.ok(lia().x < 8);
  assert.equal(lia().hp, 40);
  assert.ok(said(/descubre una trampa: Foso/));
  walk(7);
  box.dice = () => 12; // 12 + 3 + 3
  go({ type: 'trap/disarm', id: c.map.traps![0].id }, ana);
  assert.equal(c.map.traps![0].spent, true);
  assert.throws(() => go({ type: 'trap/trigger', id: c.map.traps![0].id }, ana), /Solo el DM/);
});

test('en combate la trampa corta el movimiento y solo se cobra lo andado', () => {
  const { go, lia, walk } = table();
  go({ type: 'traps/add', trap: { ...pit, save: undefined, atk: 9, condition: undefined } });
  go({ type: 'combat/start' });
  walk(10);
  assert.equal(lia().x, 8);
  assert.equal(lia().turn!.moved, 15);
  assert.equal(lia().turn!.undo, undefined);
  assert.equal(lia().hp, 30);
});

test('puerta con llave: se fuerza o se abre con ganzúa estando al lado', () => {
  const { c, go, box, lia } = table();
  go({ type: 'walls/add', walls: [{ x1: 7, y1: 5, x2: 7, y2: 6, door: true }] });
  const id = c.map.walls![0].id;
  go({ type: 'walls/update', id, patch: { locked: true, dc: 18 } });
  assert.equal(viewFor(c, ana, []).map.walls![0].dc, undefined);
  assert.throws(() => go({ type: 'door/toggle', id }, ana), /con llave/);
  lia().x = 4;
  assert.throws(() => go({ type: 'door/force', id, how: 'ganzua' }, ana), /Acerca tu ficha/);
  lia().x = 6;
  go({ type: 'door/force', id, how: 'ganzua' }, ana);
  assert.equal(c.map.walls![0].open, undefined);
  box.dice = () => 12;
  go({ type: 'door/force', id, how: 'ganzua' }, ana);
  assert.deepEqual([c.map.walls![0].open, c.map.walls![0].locked], [true, undefined]);
});

test('Buscar encuentra trampas y puertas secretas', () => {
  const { c, go, box, lia } = table();
  go({ type: 'traps/add', trap: pit });
  go({ type: 'walls/add', walls: [{ x1: 5, y1: 4, x2: 6, y2: 4, door: true }] });
  go({ type: 'walls/update', id: c.map.walls![0].id, patch: { secret: true } });
  box.dice = () => 16;
  go({ type: 'turn/act', tokenId: lia().id, act: 'buscar' }, ana);
  assert.equal(c.map.traps![0].seen, true);
  assert.equal(c.map.walls![0].secret, undefined);
});

test('antorchas del mapa y penumbra', () => {
  const { c, go } = table();
  go({ type: 'map/update', patch: { vision: true, light: 'oscuridad' } });
  go({ type: 'token/addProp', prop: 'antorcha', x: 15, y: 5 });
  const pcs = c.tokens.filter((t) => t.kind === 'pc');
  const seen = visibleCells(c, pcs);
  assert.ok(seen.has('15,5') && seen.has('20,5') && !seen.has('26,5') && !seen.has('5,12'));
  const dim = new Set(dimCells(c, seen));
  assert.ok(!dim.has('15,5') && dim.has('21,5'));
  go({ type: 'map/update', patch: { light: 'penumbra' } });
  assert.ok(visibleCells(c, pcs).has('28,15'));
});

test('destapar una sala respeta paredes y puertas cerradas', () => {
  const { c, go } = table();
  go({ type: 'walls/add', walls: [{ x1: 3, y1: 0, x2: 3, y2: 3 }, { x1: 0, y1: 3, x2: 3, y2: 3, door: true }] });
  go({ type: 'fog/room', x: 1, y: 1 });
  assert.equal(c.map.revealed.length, 9);
});

test('cada mapa pone su música al llegar y en combate, y luego vuelve la de antes', () => {
  const { c, go } = table();
  const ids = () => c.ambience?.tracks.map((t) => t.id).join();
  go({ type: 'sound/set', tracks: [{ id: 'bosque', volume: 0.5 }] });
  go({ type: 'sound/scene', when: 'combate', tracks: [{ id: 'combate', volume: 0.6 }] });
  assert.equal(ids(), 'bosque');
  go({ type: 'combat/start' });
  assert.equal(ids(), 'combate');
  assert.equal(viewFor(c, ana, []).map.sound, undefined);
  go({ type: 'combat/end' });
  assert.equal(ids(), 'bosque');
  go({ type: 'maps/add', name: 'Cripta' });
  go({ type: 'sound/scene', when: 'llegar', tracks: [{ id: 'mazmorra', volume: 0.4 }] });
  assert.equal(ids(), 'bosque'); // el DM solo la está preparando
  go({ type: 'maps/switch', id: c.mapId!, bring: true });
  assert.equal(ids(), 'mazmorra');
});
