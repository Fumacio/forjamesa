import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, newCampaign, viewFor, initiativeOrder, ActionError } from './reducer.ts';
import type { Character } from '../shared/types.ts';
import { defaultAbilities } from '../shared/rules.ts';

const gm = { name: 'DM', isGm: true };
const ana = { name: 'Ana', isGm: false };
const rng = () => 10;

const pc = (over: Partial<Character> = {}): Character => ({
  id: '', name: 'Lyra', player: 'Ana', race: 'Elfa', className: 'Pícara', level: 3, ac: 14, maxHp: 20, hp: 20, tempHp: 0,
  speed: 30, abilities: { ...defaultAbilities(), dex: 16 }, saveProficiencies: [], attacks: [], color: '#5fa8ff', imageUrl: '',
  notes: '', updatedAt: 0, ...over,
});

test('flujo de combate completo', () => {
  const c = newCampaign('Prueba', '');
  applyAction(c, { type: 'character/upsert', character: pc() }, ana, rng);
  const charId = c.characters[0].id;
  applyAction(c, { type: 'token/addCharacter', characterId: charId }, ana, rng);
  applyAction(c, { type: 'token/addMonster', monsterId: 'srd-goblin', count: 2 }, gm, rng);
  assert.equal(c.tokens.length, 3);
  assert.equal(c.tokens[1].name, 'Goblin 1');

  applyAction(c, { type: 'combat/start' }, gm, rng);
  assert.ok(c.combat.active);
  assert.equal(c.combat.round, 1);
  // Todos tiran 10: Lyra (+3) va primero
  assert.equal(initiativeOrder(c)[0].name, 'Lyra');
  assert.equal(c.combat.turnTokenId, c.tokens[0].id);

  // Ana puede pasar su propio turno
  applyAction(c, { type: 'combat/next' }, ana, rng);
  assert.notEqual(c.combat.turnTokenId, c.tokens[0].id);
  // ...pero no el de un goblin
  assert.throws(() => applyAction(c, { type: 'combat/next' }, ana, rng), ActionError);

  applyAction(c, { type: 'combat/next' }, gm, rng);
  applyAction(c, { type: 'combat/next' }, gm, rng);
  assert.equal(c.combat.round, 2);

  const lyra = c.tokens[0];
  applyAction(c, { type: 'token/update', id: lyra.id, patch: { tempHp: 5 } }, ana, rng);
  applyAction(c, { type: 'token/damage', id: lyra.id, amount: 8 }, gm, rng);
  assert.equal(lyra.tempHp, 0);
  assert.equal(lyra.hp, 17);
  assert.equal(c.characters[0].hp, 17, 'la ficha del personaje se sincroniza');

  applyAction(c, { type: 'token/damage', id: lyra.id, amount: 50 }, gm, rng);
  assert.equal(lyra.hp, 0);
  assert.ok(lyra.conditions.includes('Inconsciente'));
  applyAction(c, { type: 'token/damage', id: lyra.id, amount: -4 }, gm, rng);
  assert.equal(lyra.hp, 4);
  assert.ok(!lyra.conditions.includes('Inconsciente'));

  applyAction(c, { type: 'combat/end' }, gm, rng);
  assert.equal(c.combat.active, false);
});

test('permisos de jugador', () => {
  const c = newCampaign('Prueba', '');
  assert.throws(() => applyAction(c, { type: 'token/addMonster', monsterId: 'srd-goblin' }, ana, rng), ActionError);
  applyAction(c, { type: 'character/upsert', character: pc({ player: 'Otro' }) }, ana, rng);
  assert.equal(c.characters[0].player, 'Ana', 'un jugador solo crea fichas a su nombre');
  applyAction(c, { type: 'token/addMonster', monsterId: 'srd-goblin' }, gm, rng);
  assert.throws(() => applyAction(c, { type: 'token/move', id: c.tokens[0].id, x: 1, y: 1 }, ana, rng), ActionError);
});

test('la vista del jugador oculta secretos', () => {
  const c = newCampaign('Prueba', '');
  applyAction(c, { type: 'token/addMonster', monsterId: 'srd-orco', hidden: true }, gm, rng);
  applyAction(c, { type: 'token/addMonster', monsterId: 'srd-goblin' }, gm, rng);
  applyAction(c, { type: 'chat/send', text: '/gr 1d20' }, gm, rng);
  applyAction(c, { type: 'note/upsert', note: { id: '', title: 'Secreto', body: '', shared: false, updatedAt: 0 } }, gm, rng);
  const v = viewFor(c, ana, []);
  assert.equal(v.tokens.length, 1);
  assert.equal(v.tokens[0].maxHp, -1);
  assert.equal(v.chat.length, 0);
  assert.equal(v.notes.length, 0);
  assert.equal(viewFor(c, gm, []).chat.length, 1);
});

test('comandos de chat', () => {
  const c = newCampaign('Prueba', '');
  applyAction(c, { type: 'chat/send', text: '/r 2d6+1 # Bola de fuego' }, ana, rng);
  assert.equal(c.chat[0].roll?.total, 21);
  assert.equal(c.chat[0].label, 'Bola de fuego');
  assert.throws(() => applyAction(c, { type: 'chat/send', text: '/r abc' }, ana, rng), ActionError);
});

test('los estados con duración caducan al empezar el turno', () => {
  const c = newCampaign('Prueba', '');
  applyAction(c, { type: 'token/addMonster', monsterId: 'srd-goblin', count: 2 }, gm, rng);
  const [a, b] = c.tokens;
  applyAction(c, { type: 'token/update', id: a.id, patch: { initiative: 20 } }, gm, rng);
  applyAction(c, { type: 'token/update', id: b.id, patch: { initiative: 5 } }, gm, rng);
  applyAction(c, { type: 'token/update', id: a.id, patch: { conditions: ['Aturdido', 'Derribado'], condRounds: { Aturdido: 1 } } }, gm, rng);
  applyAction(c, { type: 'combat/start' }, gm, rng);
  assert.ok(a.conditions.includes('Aturdido'), 'empezar el combate no descuenta');
  applyAction(c, { type: 'combat/next' }, gm, rng); // turno de b
  applyAction(c, { type: 'combat/next' }, gm, rng); // vuelve a a: caduca
  assert.deepEqual(a.conditions, ['Derribado']);
  assert.ok(c.chat.some((m) => m.text.includes('ya no está: Aturdido')));
});

test('atrezo: el DM coloca y gira objetos; los jugadores no', () => {
  const c = newCampaign('Prueba', '');
  applyAction(c, { type: 'token/addProp', prop: 'mesa', x: 3, y: 4 }, gm, rng);
  const t = c.tokens[0];
  assert.equal(t.prop, 'mesa');
  assert.equal(t.size, 2);
  assert.equal(t.inCombat, false);
  assert.deepEqual([t.x, t.y], [3, 4]);
  applyAction(c, { type: 'token/update', id: t.id, patch: { rotation: 5 } }, gm, rng);
  assert.equal(t.rotation, 1);
  assert.throws(() => applyAction(c, { type: 'token/addProp', prop: 'mesa' }, ana, rng), ActionError);
  assert.throws(() => applyAction(c, { type: 'token/addProp', prop: 'nave-espacial' }, gm, rng), ActionError);
});

test('escenas preajustadas: cambian el terreno y sustituyen el atrezo', () => {
  const c = newCampaign('Prueba', '');
  applyAction(c, { type: 'token/addProp', prop: 'roca' }, gm, rng);
  applyAction(c, { type: 'token/addMonster', monsterId: 'srd-goblin' }, gm, rng);
  applyAction(c, { type: 'scene/apply', scene: 'taberna' }, gm, rng);
  assert.equal(c.map.background, '/textures/taberna.jpg');
  assert.equal(c.map.cols, 18);
  assert.ok(!c.tokens.some((t) => t.prop === 'roca'));
  assert.ok(c.tokens.some((t) => t.prop === 'mesa'));
  assert.ok(c.tokens.some((t) => t.kind === 'monster'), 'las criaturas se mantienen');
  for (const t of c.tokens) assert.ok(t.x + t.size <= c.map.cols && t.y + t.size <= c.map.rows);
  assert.throws(() => applyAction(c, { type: 'scene/apply', scene: 'taberna' }, ana, rng), ActionError);
  applyAction(c, { type: 'props/clear' }, gm, rng);
  assert.ok(!c.tokens.some((t) => t.prop));
});

test('pintar terreno por casillas y recortar al achicar el mapa', () => {
  const c = newCampaign('Prueba', '');
  applyAction(c, { type: 'terrain/paint', cells: ['0,0', '1,0', '29,19', '99,99'], terrain: 'mazmorra' }, gm, rng);
  assert.deepEqual(c.map.tiles, { '0,0': 'mazmorra', '1,0': 'mazmorra', '29,19': 'mazmorra' });
  applyAction(c, { type: 'terrain/paint', cells: ['1,0'], terrain: null }, gm, rng);
  assert.deepEqual(Object.keys(c.map.tiles!), ['0,0', '29,19']);
  applyAction(c, { type: 'map/update', patch: { cols: 10, rows: 10 } }, gm, rng);
  assert.deepEqual(Object.keys(c.map.tiles!), ['0,0']);
  assert.throws(() => applyAction(c, { type: 'terrain/paint', cells: ['2,2'], terrain: 'lava' }, gm, rng), ActionError);
  assert.throws(() => applyAction(c, { type: 'terrain/paint', cells: ['2,2'], terrain: 'musgo' }, ana, rng), ActionError);
  applyAction(c, { type: 'terrain/clear' }, gm, rng);
  assert.deepEqual(c.map.tiles, {});
});

test('diario único y vaciar el mapa', () => {
  const c = newCampaign('Prueba', '');
  applyAction(c, { type: 'journal/update', text: 'Sesión 1: llegan al faro.' }, gm, rng);
  assert.equal(c.journal!.text, 'Sesión 1: llegan al faro.');
  assert.equal(viewFor(c, ana, []).journal!.text, '', 'privado por defecto');
  applyAction(c, { type: 'journal/update', shared: true }, gm, rng);
  assert.equal(viewFor(c, ana, []).journal!.text, 'Sesión 1: llegan al faro.');
  assert.throws(() => applyAction(c, { type: 'journal/update', text: 'x' }, ana, rng), ActionError);

  // Campaña antigua con notas sueltas
  const old = newCampaign('Vieja', '');
  delete old.journal;
  old.notes = [{ id: 'a', title: 'Sesión 2', body: 'B', shared: false, updatedAt: 0 }, { id: 'b', title: 'Sesión 1', body: 'A', shared: true, updatedAt: 0 }];
  const v = viewFor(old, gm, []);
  assert.equal(v.journal!.text, '## Sesión 1\n\nA\n\n## Sesión 2\n\nB');

  applyAction(c, { type: 'token/addProp', prop: 'mesa' }, gm, rng);
  applyAction(c, { type: 'token/addMonster', monsterId: 'srd-goblin' }, gm, rng);
  applyAction(c, { type: 'terrain/paint', cells: ['1,1'], terrain: 'musgo' }, gm, rng);
  applyAction(c, { type: 'map/clear' }, gm, rng);
  assert.equal(c.tokens.length, 0);
  assert.deepEqual(c.map.tiles, {});
});

test('los monstruos caídos no tienen turno', () => {
  const c = newCampaign('Prueba', '');
  applyAction(c, { type: 'character/upsert', character: pc() }, ana, rng);
  applyAction(c, { type: 'token/addCharacter', characterId: c.characters[0].id }, ana, rng);
  applyAction(c, { type: 'token/addMonster', monsterId: 'srd-goblin', count: 2 }, gm, rng);
  applyAction(c, { type: 'combat/start' }, gm, rng);
  const [lyra, g1, g2] = initiativeOrder(c);
  assert.equal(c.combat.turnTokenId, lyra.id);
  applyAction(c, { type: 'token/damage', id: g1.id, amount: 99 }, gm, rng);
  applyAction(c, { type: 'combat/next' }, ana, rng);
  assert.equal(c.combat.turnTokenId, g2.id, 'salta al goblin caído');
  // Un personaje a 0 PG sí conserva su turno
  applyAction(c, { type: 'token/damage', id: lyra.id, amount: 99 }, gm, rng);
  applyAction(c, { type: 'combat/next' }, gm, rng);
  assert.equal(c.combat.turnTokenId, lyra.id);
  assert.equal(c.combat.round, 2);
});

test('el DM puede escribir en privado a un jugador', () => {
  const c = newCampaign('Prueba', '');
  applyAction(c, { type: 'chat/send', text: '/w Ana: hay una trampa' }, gm, rng);
  applyAction(c, { type: 'chat/send', text: '/w nota solo para mí' }, gm, rng);
  const anaView = viewFor(c, ana, []);
  assert.deepEqual(anaView.chat.map((m) => m.text), ['hay una trampa']);
  assert.equal(c.chat[0].to, 'Ana');
  const bob = viewFor(c, { name: 'Bob', isGm: false }, []);
  assert.equal(bob.chat.length, 0);
});

test('lanzar un conjuro gasta el espacio, tira salvaciones y aplica el daño', () => {
  const c = newCampaign('Conjuros', '');
  const spells = [{ id: 'hacer-anicos' }, { id: 'proyectil-magico' }, { id: 'curar-heridas' }, { id: 'contorno-borroso' }, { id: 'calentar-metal' }];
  applyAction(c, { type: 'character/upsert', character: pc({ level: 8, abilities: { ...defaultAbilities(), int: 20 }, spells, slots: [2, 3] }) }, gm, rng);
  const ch = c.characters[0];
  applyAction(c, { type: 'token/addCharacter', characterId: ch.id }, gm, rng);
  applyAction(c, { type: 'token/addMonster', monsterId: 'srd-ogro', count: 2 }, gm, rng);
  const [me, a, b] = c.tokens;
  Object.assign(a, { hp: 59, maxHp: 59 });
  Object.assign(b, { hp: 59, maxHp: 59 });

  // d20 = 10 (+3 de Con) falla contra CD 16; 3d8 con el rng fijo = 30
  applyAction(c, { type: 'spell/cast', characterId: ch.id, spellId: 'hacer-anicos', slot: 2, targets: [a.id, b.id] }, gm, rng);
  assert.equal(a.hp, 29);
  assert.equal(b.hp, 29);
  assert.equal(ch.slotsUsed![1], 1);
  assert.ok(c.chat.some((m) => m.fx?.name === 'Hacer añicos' && m.fx.to.length === 2));

  // 3 dardos entre 2 objetivos: 2 y 1
  applyAction(c, { type: 'spell/cast', characterId: ch.id, spellId: 'proyectil-magico', slot: 1, targets: [a.id, b.id] }, gm, () => 1);
  assert.equal(a.hp, 25);
  assert.equal(b.hp, 27);

  // Un jugador gasta su espacio y se aplica a sí mismo; con el daño manual no toca a los monstruos
  applyAction(c, { type: 'combat/free', manual: true }, gm, rng);
  me.hp = 5;
  applyAction(c, { type: 'spell/cast', characterId: ch.id, spellId: 'curar-heridas', targets: [me.id] }, ana, () => 3);
  assert.equal(me.hp, 13);
  applyAction(c, { type: 'spell/cast', characterId: ch.id, spellId: 'contorno-borroso' }, ana, rng);
  assert.ok(me.conditions.includes('Borroso') && me.conditions.includes('Concentración'));
  applyAction(c, { type: 'spell/cast', characterId: ch.id, spellId: 'calentar-metal', targets: [a.id] }, ana, rng);
  assert.equal(a.hp, 25);

  // Sin espacios no se puede; la ficha no los devuelve al guardarse, el descanso sí
  assert.throws(() => applyAction(c, { type: 'spell/cast', characterId: ch.id, spellId: 'hacer-anicos', targets: [a.id] }, gm, rng), ActionError);
  applyAction(c, { type: 'character/upsert', character: { ...ch, slotsUsed: [] } }, gm, rng);
  assert.equal(c.characters[0].slotsUsed![1], 3);
  applyAction(c, { type: 'character/rest', characterId: ch.id }, ana, rng);
  assert.deepEqual(c.characters[0].slotsUsed, []);
  assert.throws(() => applyAction(c, { type: 'spell/cast', characterId: ch.id, spellId: 'curar-heridas' }, { name: 'Otro', isGm: false }, rng), ActionError);
});

test('arrastrar al mapa: cae donde se suelta y no sirve para saltarse el movimiento', () => {
  const c = newCampaign('Arrastre', '');
  applyAction(c, { type: 'character/upsert', character: pc() }, ana, rng);
  const characterId = c.characters[0].id;
  applyAction(c, { type: 'token/addCharacter', characterId, x: 3, y: 2 }, ana, rng);
  const t = c.tokens[0];
  assert.deepEqual([t.x, t.y], [3, 2]);
  applyAction(c, { type: 'token/addCharacter', characterId, x: 5, y: 2 }, ana, rng);
  assert.deepEqual([c.tokens.length, t.x], [1, 5]); // ya estaba: se recoloca
  applyAction(c, { type: 'token/addMonster', monsterId: 'srd-ogro', x: 999, y: 4 }, gm, rng);
  assert.deepEqual([c.tokens[1].x, c.tokens[1].y], [c.map.cols - 2, 4]);
  applyAction(c, { type: 'combat/start' }, gm, rng);
  assert.throws(() => applyAction(c, { type: 'token/addCharacter', characterId, x: 9, y: 9 }, ana, rng), /ya está en la mesa/);
  applyAction(c, { type: 'token/addCharacter', characterId, x: 9, y: 9 }, gm, rng);
  assert.deepEqual([t.x, t.y, t.turn!.moved], [9, 9, 0]);
  assert.throws(() => applyAction(c, { type: 'token/addCharacter', characterId, x: 1, y: 1 }, { name: 'Beto', isGm: false }, rng), /No es tu personaje/);
});
