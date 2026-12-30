import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { applyAction, newCampaign, viewFor, ActionError } from './reducer.ts';
import { remember, travel } from './history.ts';
import { exportCampaign, importCampaign, listCopies, restoreCopy, saveCopy } from './backup.ts';
import type { Action, Character } from '../shared/types.ts';
import { defaultAbilities } from '../shared/rules.ts';
import { areaCells, areaOf, tokensIn } from '../shared/areas.ts';
import { inSight } from '../shared/vision.ts';
import { SPELL_BY_ID } from '../shared/spells.ts';
import { loadOf } from '../shared/items.ts';

const gm = { name: 'DM', isGm: true };
const ana = { name: 'Ana', isGm: false };
const rng = () => 10;
const pc = (over: Partial<Character> = {}): Character => ({
  id: '', name: 'Sara', player: 'Ana', race: 'Humano', className: 'Mago', level: 5, ac: 12, maxHp: 30, hp: 30, tempHp: 0, speed: 30,
  abilities: defaultAbilities(), saveProficiencies: [], attacks: [], color: '#fff', imageUrl: '', notes: '', updatedAt: 0, ...over,
});

function table() {
  const c = newCampaign('Mesa', '');
  const go = (a: Action, who = gm, r = rng) => applyAction(c, a, who, r);
  const fails = (a: Action, why: RegExp, who = gm) => assert.throws(() => applyAction(c, a, who, rng), (e) => e instanceof ActionError && why.test(e.message));
  go({ type: 'character/upsert', character: pc() });
  go({ type: 'token/addCharacter', characterId: c.characters[0].id, x: 2, y: 5 });
  return { c, go, fails, ch: () => c.characters[0], me: () => c.tokens.find((t) => t.kind === 'pc')! };
}

test('deshacer y rehacer devuelve la mesa sin tocar el chat', () => {
  const { c, go, me } = table();
  const step = (a: Action) => {
    const done = remember(c, a, 'DM');
    go(a);
    done();
  };
  step({ type: 'token/damage', id: me().id, amount: 12 });
  go({ type: 'chat/send', text: 'hola' });
  assert.equal(me().hp, 18);
  assert.equal(travel(c, 'undo'), 'daño de Sara');
  assert.equal(me().hp, 30);
  assert.equal(c.characters[0].hp, 30);
  assert.ok(c.chat.some((m) => m.text === 'hola'));
  assert.equal(travel(c, 'redo'), 'daño de Sara');
  assert.equal(me().hp, 18);
  assert.equal(travel(c, 'redo'), null);
});

test('mapas: el DM prepara otro sin que lo vean y después lleva al grupo', () => {
  const { c, go, fails, me } = table();
  const first = viewFor(c, gm, []).mapList![0];
  go({ type: 'maps/add', name: 'Cueva' });
  assert.equal(c.mapName, 'Cueva');
  assert.equal(c.tokens.length, 0);
  // Los jugadores siguen en el primero y pueden moverse
  const theirs = viewFor(c, ana, []);
  assert.equal(theirs.mapName, 'Mapa 1');
  assert.equal(theirs.tokens.length, 1);
  assert.equal(theirs.maps, undefined);
  go({ type: 'token/move', id: theirs.tokens[0].id, x: 4, y: 5 }, ana);
  assert.equal(c.mapName, 'Cueva');
  assert.equal(viewFor(c, ana, []).tokens[0].x, 4);
  fails({ type: 'maps/remove', id: c.partyMapId! }, /jugadores/);
  fails({ type: 'maps/switch', id: c.mapId!, bring: true }, /Solo/, ana);
  go({ type: 'maps/switch', id: c.mapId!, bring: true });
  assert.equal(viewFor(c, ana, []).mapName, 'Cueva');
  assert.equal(me().hp, 30);
  // Al volver, la ficha vuelve con los PG actuales
  go({ type: 'token/damage', id: me().id, amount: 5 });
  go({ type: 'maps/switch', id: c.maps![0].id, bring: true });
  assert.equal(c.mapName, 'Mapa 1');
  assert.equal(me().hp, 25);
  assert.equal(c.tokens.filter((t) => t.kind === 'pc').length, 1);
  assert.equal(first.name, 'Mapa 1');
  go({ type: 'maps/remove', id: c.maps![0].id });
  assert.equal(viewFor(c, gm, []).mapList!.length, 1);
});

test('encuentros y grupos de fichas', () => {
  const { c, go, fails } = table();
  go({ type: 'encounter/save', encounter: { id: '', name: 'Emboscada', items: [{ monsterId: 'srd-goblin', count: 3 }, { monsterId: 'srd-ogro', count: 1, hidden: true }] } });
  go({ type: 'encounter/place', id: c.encounters![0].id, x: 20, y: 10 });
  const mon = c.tokens.filter((t) => t.kind === 'monster');
  assert.equal(mon.length, 4);
  assert.equal(new Set(mon.map((t) => `${t.x},${t.y}`)).size, 4);
  assert.equal(viewFor(c, ana, []).tokens.length, 4); // el ogro está oculto
  assert.equal(viewFor(c, ana, []).encounters, undefined);

  const ids = mon.map((t) => t.id);
  const before = mon.map((t) => t.x);
  go({ type: 'tokens/move', ids, dx: 100, dy: 0 });
  assert.ok(mon.every((t, i) => t.x - before[i] === mon[0].x - before[0] && t.x + t.size <= c.map.cols));
  go({ type: 'tokens/bulk', ids, op: 'damage', amount: 500 });
  assert.ok(mon.every((t) => t.hp === 0));
  go({ type: 'tokens/bulk', ids, op: 'condition', condition: 'Derribado' });
  assert.ok(mon.every((t) => t.conditions.includes('Derribado')));
  fails({ type: 'tokens/bulk', ids, op: 'remove' }, /Solo/, ana);
  go({ type: 'token/duplicate', id: ids[0] });
  assert.equal(c.tokens[c.tokens.length - 1].name, 'Goblin 4');
  go({ type: 'tokens/bulk', ids, op: 'remove' });
  assert.equal(c.tokens.length, 2);
});

test('paredes: cortan la vista, el paso y los ataques; las puertas se abren de cerca', () => {
  const { c, go, fails, me } = table();
  go({ type: 'token/addMonster', monsterId: 'srd-goblin', x: 8, y: 5 });
  const goblin = c.tokens[1];
  go({ type: 'walls/add', walls: [{ x1: 5, y1: 0, x2: 5, y2: 5 }, { x1: 5, y1: 5, x2: 5, y2: 6, door: true }, { x1: 5, y1: 6, x2: 5, y2: 20 }] });
  assert.equal(inSight(c.map, me(), goblin), false);
  go({ type: 'map/update', patch: { vision: true } });
  let v = viewFor(c, ana, []);
  assert.equal(v.tokens.length, 1);
  assert.ok(v.seen!.includes('3,5') && !v.seen!.includes('8,5'));
  assert.ok(c.map.explored!.includes('3,5'));
  fails({ type: 'token/move', id: me().id, x: 7, y: 5 }, /pared/, ana);
  const door = c.map.walls![1];
  fails({ type: 'door/toggle', id: door.id }, /Acerca/, ana);
  go({ type: 'token/move', id: me().id, x: 4, y: 5 }, ana);
  go({ type: 'walls/update', id: door.id, patch: { locked: true } });
  fails({ type: 'door/toggle', id: door.id }, /llave/, ana);
  go({ type: 'walls/update', id: door.id, patch: { locked: false, secret: true } });
  assert.equal(viewFor(c, ana, []).map.walls![1].door, undefined);
  go({ type: 'walls/update', id: door.id, patch: { secret: false } });
  go({ type: 'door/toggle', id: door.id }, ana);
  v = viewFor(c, ana, []);
  assert.equal(v.tokens.length, 2);
  go({ type: 'token/move', id: me().id, x: 7, y: 5 }, ana);

  // A oscuras, un humano solo ve lo que tiene al lado o lo que está iluminado
  go({ type: 'token/move', id: goblin.id, x: 20, y: 5 });
  go({ type: 'map/update', patch: { light: 'oscuridad' } });
  assert.equal(viewFor(c, ana, []).tokens.length, 1);
  go({ type: 'token/update', id: goblin.id, patch: { light: 20 } });
  assert.equal(viewFor(c, ana, []).tokens.length, 2);
  go({ type: 'token/update', id: goblin.id, patch: { light: 0 } });
  go({ type: 'character/upsert', character: { ...c.characters[0], darkvision: 120 } });
  assert.equal(viewFor(c, ana, []).tokens.length, 2);
});

test('áreas: forma, quién queda dentro y conjuro lanzado sobre un punto', () => {
  const map = { cols: 30, rows: 20, feetPerCell: 5 };
  const me = { x: 10, y: 10, size: 1 };
  const ball = areaOf(SPELL_BY_ID.get('bola-de-fuego')!)!;
  assert.deepEqual(ball, { shape: 'circulo', feet: 20, from: 'punto' });
  assert.ok(areaCells(ball, null, { x: 5, y: 5 }, map).length > 40);
  const cone = areaCells(areaOf(SPELL_BY_ID.get('manos-ardientes')!)!, me, { x: 20, y: 10.5 }, map);
  assert.ok(cone.some(([x, y]) => x === 13 && y === 10) && !cone.some(([x]) => x <= 10 || x > 13));
  assert.equal(areaCells(areaOf(SPELL_BY_ID.get('ola-atronadora')!)!, me, { x: 20, y: 10.5 }, map).length, 9);
  assert.equal(areaOf(SPELL_BY_ID.get('bendecir')!), null);
  assert.equal(tokensIn(cone, [{ x: 12, y: 10, size: 1 }, { x: 8, y: 10, size: 1 }]).length, 1);

  const { c, go, fails, ch } = table();
  go({ type: 'character/upsert', character: { ...ch(), spells: [{ id: 'bola-de-fuego' }], slots: [0, 0, 2] } });
  go({ type: 'token/addMonster', monsterId: 'srd-ogro', x: 15, y: 5 });
  go({ type: 'token/addMonster', monsterId: 'srd-ogro', x: 27, y: 5 });
  const [near, far] = c.tokens.slice(1);
  Object.assign(near, { hp: 200, maxHp: 200 });
  const cast: Action = { type: 'spell/cast', characterId: ch().id, spellId: 'bola-de-fuego', targets: [near.id, far.id], at: { x: 16, y: 6 } };
  const hp = far.hp;
  go(cast, ana);
  assert.ok(near.hp < 200);
  assert.equal(far.hp, hp);
  assert.ok(c.chat.some((m) => m.fx?.cells?.length));
  go({ type: 'combat/start' });
  c.combat.turnTokenId = c.tokens[0].id;
  c.map.feetPerCell = 50;
  fails({ ...cast, at: { x: 28, y: 6 } } as Action, /Ese punto/, ana);
});

test('concentración: se tira sola al recibir daño', () => {
  const { c, go, me } = table();
  go({ type: 'token/update', id: me().id, patch: { conditions: ['Concentración'] } });
  go({ type: 'token/damage', id: me().id, amount: 6 });
  assert.ok(me().conditions.includes('Concentración')); // 10 contra CD 10
  go({ type: 'token/damage', id: me().id, amount: 6 }, gm, () => 5);
  assert.ok(!me().conditions.includes('Concentración'));
  assert.ok(c.chat.some((m) => /pierde la concentración/.test(m.text)));
});

test('botín: se reparte, se toma y se pasa de mano', () => {
  const { c, go, fails, ch } = table();
  go({ type: 'character/upsert', character: pc({ name: 'Otro', player: 'Beto' }) });
  const other = c.characters[1];
  go({ type: 'loot/add', item: { name: 'Poción', qty: 3, weight: 0.25 } });
  go({ type: 'loot/update', coins: { platino: 0, oro: 101, electro: 0, plata: 0, cobre: 0 } });
  assert.equal(viewFor(c, ana, []).loot, undefined);
  const id = c.loot!.items[0].id;
  fails({ type: 'loot/take', id, characterId: ch().id }, /No puedes/, ana);
  go({ type: 'loot/update', shown: true });
  fails({ type: 'loot/take', id, characterId: other.id }, /No puedes/, ana);
  go({ type: 'loot/take', id, characterId: ch().id, qty: 2 }, ana);
  assert.equal(c.loot!.items[0].qty, 1);
  assert.equal(ch().items![0].qty, 2);
  go({ type: 'loot/split', characterIds: [ch().id, other.id] });
  assert.equal(ch().coins!.oro, 50);
  assert.equal(c.loot!.coins.oro, 1);
  go({ type: 'item/give', from: ch().id, id: ch().items![0].id, to: other.id, qty: 1 }, ana);
  assert.equal(other.items![0].qty, 1);
  assert.deepEqual(loadOf(ch()), { kg: 0.8, max: 75 });
});

test('copia de seguridad: ida y vuelta con imágenes, y copias automáticas', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mesa-'));
  try {
    const { c, go } = table();
    fs.writeFileSync(path.join(dir, 'foto.png'), Buffer.from('89504e470d0a1a0a00000000', 'hex'));
    fs.writeFileSync(path.join(dir, 'trampa.png'), '<script>alert(1)</script>');
    c.map.background = '/uploads/foto.png';
    c.characters[0].imageUrl = '/uploads/trampa.png';
    go({ type: 'maps/add', name: 'Cueva' });
    const file = JSON.parse(JSON.stringify(exportCampaign(c, dir)));
    const copy = importCampaign(file, dir);
    assert.notEqual(copy.id, c.id);
    assert.notEqual(copy.joinCode, c.joinCode);
    assert.equal(copy.characters[0].name, 'Sara');
    const bg = copy.maps![0].map.background;
    assert.ok(/^\/uploads\//.test(bg) && bg !== '/uploads/foto.png' && fs.existsSync(path.join(dir, path.basename(bg))));
    assert.equal(copy.characters[0].imageUrl, '/uploads/trampa.png'); // lo que no es imagen no se copia
    assert.equal(viewFor(copy, ana, []).mapName, 'Mapa 1');
    assert.throws(() => importCampaign({ hola: 1 }, dir), /no es una copia/);

    saveCopy(dir, c);
    saveCopy(dir, c); // muy seguida: no se repite
    assert.equal(listCopies(dir, c.id).length, 1);
    const code = c.joinCode;
    c.characters = [];
    restoreCopy(dir, c, listCopies(dir, c.id)[0].at);
    assert.equal(c.characters.length, 1);
    assert.equal(c.joinCode, code);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('favoritos: los marca el dueño, se guardan sin repetir y la ficha no los pisa', () => {
  const { go, fails, ch } = table();
  const fav = (key: string, on = true) => ({ type: 'character/fav' as const, characterId: ch().id, key, on });
  go(fav('r:forma de terror'), ana);
  go(fav('s:descarga-sobrenatural'), ana);
  go(fav('r:forma de terror'), ana);
  assert.deepEqual(ch().favs, ['s:descarga-sobrenatural', 'r:forma de terror']);
  go({ type: 'character/upsert', character: { ...ch(), favs: [] } }, ana);
  assert.equal(ch().favs!.length, 2);
  fails(fav('x:nada'), /favorito/, ana);
  fails(fav('b:esquivar'), /No es tu personaje/, { ...ana, name: 'Beto' });
  go(fav('r:forma de terror', false), ana);
  assert.deepEqual(ch().favs, ['s:descarga-sobrenatural']);
});
