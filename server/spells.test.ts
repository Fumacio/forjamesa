import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, newCampaign } from './reducer.ts';
import type { Action, Character, Token } from '../shared/types.ts';
import { defaultAbilities } from '../shared/rules.ts';
import { findMonster } from '../shared/srd.ts';
import { acOf, speedOf } from '../shared/turns.ts';
import { darkvisionOf } from '../shared/vision.ts';

const gm = { name: 'DM', isGm: true };
const hero = (over: Partial<Character> = {}): Character => ({
  id: '', name: 'Lía', player: 'Ana', race: 'Humano', className: 'Mago', level: 9, ac: 13, maxHp: 60, hp: 60, tempHp: 0, speed: 30,
  abilities: { ...defaultAbilities(), int: 18, wis: 18, cha: 18, dex: 14, str: 16 }, saveProficiencies: [], attacks: [{ id: 'maza', name: 'Maza', toHit: 7, damage: '1d6+3', damageType: 'contundente' }],
  color: '#5fa8ff', imageUrl: '', notes: '', updatedAt: 0, spellAbility: 'int', slots: [4, 3, 3, 3, 3, 1, 1, 1, 1], ...over,
});

/** Lía en (5,5), primera en actuar, con un monstruo pegado. Los dados salen de `box.dice`. */
function table(spells: string[], over: Partial<Character> = {}, monster = 'srd-ogro') {
  const c = newCampaign('Conjuros', '');
  const box = { dice: (n: number) => Math.min(n, 10) };
  const go = (a: Action) => applyAction(c, a, gm, (n) => box.dice(n));
  go({ type: 'map/update', patch: { cols: 40, rows: 40 } } as Action);
  go({ type: 'character/upsert', character: hero({ spells: spells.map((id) => ({ id })), ...over }) });
  go({ type: 'token/addCharacter', characterId: c.characters[0].id });
  go({ type: 'token/addMonster', monsterId: monster });
  const lia = () => c.tokens.find((t) => t.kind === 'pc') as Token;
  const foe = () => c.tokens.find((t) => t.kind === 'monster') as Token;
  Object.assign(lia(), { x: 5, y: 5, initiative: 20 });
  Object.assign(foe(), { x: 6, y: 5, initiative: 10, hp: 300, maxHp: 300 });
  go({ type: 'combat/start' });
  const cast = (spellId: string, slot: number, targets: string[] = [], more: object = {}) => go({ type: 'spell/cast', characterId: c.characters[0].id, spellId, slot, targets, ...more } as Action);
  const hit = (as = 'accion') => go({ type: 'turn/attack', tokenId: lia().id, attack: 'maza', targetId: foe().id, as } as Action);
  const swing = () => go({ type: 'turn/attack', tokenId: foe().id, attack: findMonster([], foe().refId)!.actions.find((a) => a.toHit !== undefined)!.name, targetId: lia().id, as: 'accion' } as Action);
  const said = (re: RegExp) => c.chat.some((m) => re.test(m.text));
  return { c, box, go, lia, foe, cast, hit, swing, said, ch: () => c.characters[0] };
}

test('Armadura de Agathys: da PG temporales, devuelve el golpe y se acaba con ellos', () => {
  const { c, go, lia, foe, cast, swing } = table(['armadura-de-agathys']);
  cast('armadura-de-agathys', 2);
  assert.equal(lia().tempHp, 10);
  go({ type: 'combat/next' });
  swing();
  assert.equal(foe().hp, 290);
  assert.equal(lia().tempHp, 0);
  assert.equal(c.effects?.length ?? 0, 0);
  assert.equal(lia().conditions.includes('Escarcha'), false);
});

test('Castigo atronador: se descarga en el próximo golpe y derriba', () => {
  const { c, foe, cast, hit, lia, box } = table(['castigo-atronador']);
  cast('castigo-atronador', 1);
  assert.ok(lia().conditions.includes('Golpe cargado'));
  box.dice = (n) => (n === 20 ? 9 : 1);
  hit();
  assert.equal(foe().hp, 300 - (1 + 3) - 2);
  assert.ok(foe().conditions.includes('Derribado'));
  assert.equal(c.effects?.length ?? 0, 0);
  assert.equal(lia().conditions.includes('Concentración'), false);
});

test('Palabra de poder: solo alcanza a quien tiene pocos PG', () => {
  const { go, foe, cast, said } = table(['palabra-de-poder-matar', 'palabra-de-poder-aturdir']);
  cast('palabra-de-poder-matar', 9, [foe().id]);
  assert.equal(foe().hp, 300);
  assert.ok(said(/más de 100 PG/));
  go({ type: 'combat/next' });
  go({ type: 'combat/next' });
  foe().hp = 120;
  cast('palabra-de-poder-aturdir', 8, [foe().id]);
  assert.ok(foe().conditions.includes('Aturdido'));
});

test('Asesino fantasmal: quema cada turno que falla la salvación', () => {
  const { go, foe, cast, box } = table(['asesino-fantasmal']);
  box.dice = (n) => (n === 20 ? 2 : 5);
  cast('asesino-fantasmal', 4, [foe().id]);
  assert.ok(foe().conditions.includes('Asustado'));
  go({ type: 'combat/next' });
  go({ type: 'combat/next' });
  assert.equal(foe().hp, 280);
});

test('Rayo de bruja: repite el daño sin volver a tirar', () => {
  const { c, go, foe, cast, box, lia } = table(['rayo-de-bruja']);
  cast('rayo-de-bruja', 1, [foe().id]);
  const left = foe().hp;
  assert.ok(left < 300);
  go({ type: 'combat/next' });
  go({ type: 'combat/next' });
  box.dice = (n) => (n === 20 ? 1 : 7);
  go({ type: 'effect/use', id: c.effects![0].id, tokenId: lia().id } as Action);
  assert.equal(foe().hp, left - 7);
});

test('Estados de conjuros: CA mínima, velocidad, visión y resistencia', () => {
  const { c, foe, lia, cast, go, swing } = table(['piel-robliza', 'zancada-prodigiosa', 'vision-en-la-oscuridad', 'proteccion-contra-armas']);
  const turn = () => (go({ type: 'combat/next' }), go({ type: 'combat/next' }));
  cast('piel-robliza', 2, [lia().id]);
  assert.equal(acOf(c, lia()), 16);
  turn();
  cast('zancada-prodigiosa', 1, [lia().id]);
  assert.equal(speedOf(c, lia()), 40);
  turn();
  cast('vision-en-la-oscuridad', 2, [lia().id]);
  assert.equal(darkvisionOf(c, lia()), 60);
  turn();
  cast('proteccion-contra-armas', 0);
  go({ type: 'combat/next' });
  swing(); // 2d8 + 4 con dados al máximo: 20, y resiste la mitad
  assert.equal(lia().hp, 50);
  assert.ok(foe());
});

test('Puerta dimensional llega donde no se ve; Paso brumoso no', () => {
  const { c, go, lia, cast } = table(['puerta-dimensional', 'paso-brumoso']);
  go({ type: 'walls/add', walls: [{ x1: 8, y1: 0, x2: 8, y2: 40 }] });
  assert.throws(() => cast('paso-brumoso', 2, [], { at: { x: 9.5, y: 5.5 } }), /ver el lugar/);
  cast('puerta-dimensional', 4, [], { at: { x: 30.5, y: 5.5 } });
  assert.equal(lia().x, 30);
  assert.ok(c);
});

test('Castigo divino: la mesa lo ofrece al impactar y gasta el espacio elegido', () => {
  const { c, go, foe, hit, ch } = table([], { className: 'Paladín', level: 5 });
  hit();
  assert.equal(c.pending?.key, 'castigo');
  assert.equal(foe().hp, 300);
  go({ type: 'reaction/answer', id: c.pending!.id, option: '2' });
  assert.equal(foe().hp, 300 - (6 + 3) - 3 * 8);
  assert.equal(ch().slotsUsed?.[1], 1);
});

test('Rasgos automáticos: crítico brutal, discípulo de la vida, aguante incansable y guarda mortal', () => {
  const barb = table([], { className: 'Bárbaro', level: 9 });
  barb.box.dice = (n) => (n === 20 ? 20 : n);
  barb.hit(); // 2d6 + 3 y un d6 más
  assert.equal(barb.foe().hp, 300 - 12 - 3 - 6);

  const cleric = table(['curar-heridas'], { className: 'Clérigo', subclass: 'Dominio de la vida', spellAbility: 'wis', hp: 10 });
  cleric.lia().hp = 10;
  cleric.cast('curar-heridas', 1, [cleric.lia().id]);
  assert.equal(cleric.lia().hp, 10 + 8 + 4 + 3);

  const orc = table([], { race: 'Semiorco', maxHp: 60, hp: 60 });
  orc.lia().hp = 5;
  orc.go({ type: 'token/damage', id: orc.lia().id, amount: 20 });
  assert.equal(orc.lia().hp, 1);
  orc.go({ type: 'token/damage', id: orc.lia().id, amount: 20 });
  assert.equal(orc.lia().hp, 0);
});

test('Esculpir conjuros deja a salvo a los aliados dentro del área', () => {
  const { c, go, lia, foe, cast, said } = table(['bola-de-fuego'], { subclass: 'Escuela de evocación' });
  go({ type: 'token/addMonster', monsterId: 'srd-goblin' });
  const pal = c.tokens[2];
  Object.assign(pal, { x: 7, y: 5, ally: true, hp: 7 });
  cast('bola-de-fuego', 3, [foe().id, pal.id], { at: { x: 8.5, y: 5.5 } });
  assert.equal(pal.hp, 7);
  assert.ok(foe().hp < 300);
  assert.ok(said(/a salvo/));
  assert.ok(lia());
});
