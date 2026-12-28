import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, newCampaign, viewFor, ActionError } from './reducer.ts';
import type { Action, Character, Token } from '../shared/types.ts';
import { defaultAbilities } from '../shared/rules.ts';
import { spellDice, spellOf, SPELLS } from '../shared/spells.ts';
import { monsterCaster } from '../shared/casters.ts';
import { findMonster } from '../shared/srd.ts';
import { pathCost } from '../shared/zones.ts';
import { movementLeft } from '../shared/turns.ts';

const gm = { name: 'DM', isGm: true };
const ana = { name: 'Ana', isGm: false };

const hero = (over: Partial<Character> = {}): Character => ({
  id: '', name: 'Lía', player: 'Ana', race: 'Humano', className: 'Mago', level: 9, ac: 13, maxHp: 60, hp: 60, tempHp: 0, speed: 30,
  abilities: { ...defaultAbilities(), int: 18, wis: 18, dex: 14 }, saveProficiencies: [], attacks: [{ id: 'daga', name: 'Daga', toHit: 6, damage: '1d4+2', damageType: 'perforante' }],
  color: '#5fa8ff', imageUrl: '', notes: '', updatedAt: 0, spellAbility: 'int', slots: [4, 3, 3, 3, 1],
  spells: ['escudo', 'absorber-elementos', 'contrahechizo', 'espiritus-guardianes', 'bola-de-fuego', 'reprension-infernal', 'muro-de-fuego', 'marca-del-cazador', 'invocar-animales', 'inmovilizar-persona', 'rayo-lunar', 'arma-espiritual', 'paso-brumoso', 'disipar-magia', 'silencio', 'proyectil-magico', 'acelerar', 'bendecir', 'invisibilidad'].map((id) => ({ id })), ...over,
});

/** Lía en (5,5), con iniciativa 20, y un monstruo al lado. `dice` se puede cambiar en medio de la pelea. */
function table(monster = 'srd-ogro', over: Partial<Character> = {}, at = { x: 6, y: 5 }) {
  const c = newCampaign('Reacciones', '');
  const box = { dice: (_: number) => 10 };
  const go = (a: Action, who = gm) => applyAction(c, a, who, (n) => box.dice(n));
  const fails = (a: Action, why: RegExp, who = gm) => assert.throws(() => go(a, who), (e) => e instanceof ActionError && why.test(e.message), String(why));
  go({ type: 'map/update', patch: { cols: 40, rows: 40 } } as Action);
  go({ type: 'character/upsert', character: hero(over) });
  go({ type: 'token/addCharacter', characterId: c.characters[0].id });
  go({ type: 'token/addMonster', monsterId: monster });
  const lia = () => c.tokens.find((t) => t.kind === 'pc') as Token;
  const foe = () => c.tokens.find((t) => t.kind === 'monster' && !t.ally) as Token;
  Object.assign(lia(), { x: 5, y: 5, initiative: 20 });
  Object.assign(foe(), { ...at, initiative: 10, hp: 300, maxHp: 300 });
  go({ type: 'combat/start' });
  const cast = (spellId: string, more: object = {}): Action => ({ type: 'spell/cast', characterId: c.characters[0].id, spellId, ...more }) as Action;
  const swing = (as: 'accion' | 'reaccion' = 'accion'): Action => ({ type: 'turn/attack', tokenId: foe().id, attack: findMonster([], foe().refId)!.actions.find((a) => a.toHit !== undefined)!.name, targetId: lia().id, as });
  const answer = (option: string | null, auto?: 'siempre' | 'nunca', who = ana) => go({ type: 'reaction/answer', id: c.pending!.id, option, auto }, who);
  const said = (re: RegExp) => c.chat.some((m) => re.test(m.text));
  return { c, box, go, fails, lia, foe, cast, swing, answer, said, ch: () => c.characters[0] };
}

test('Escudo: el golpe espera la respuesta, falla y gasta la reacción y el espacio', () => {
  const { c, go, fails, lia, swing, answer, ch } = table();
  go({ type: 'combat/next' });
  go(swing()); // 10 + 6 = 16 contra CA 13
  const p = c.pending!;
  assert.equal(p.owner, 'Ana');
  assert.ok(p.options.some((o) => o.id === 'escudo'));
  assert.equal(lia().hp, 60);
  assert.equal(c.chat.some((m) => /ataca a Lía/.test(m.text)), false); // nada pasó todavía
  // El jugador ve las opciones; otro jugador, solo a quién se espera
  assert.equal(viewFor(c, ana, []).ask!.options!.length, p.options.length);
  const other = viewFor(c, { name: 'Beto', isGm: false }, []);
  assert.deepEqual([other.ask!.mine, other.ask!.options, (other as { pending?: unknown }).pending], [false, undefined, undefined]);
  fails({ type: 'combat/next' }, /Falta decidir la reacción de Lía/);
  fails({ type: 'reaction/answer', id: p.id, option: 'escudo' }, /No controlas/, { name: 'Beto', isGm: false });
  answer('escudo');
  assert.equal(lia().hp, 60);
  assert.ok(lia().turn!.reaction && lia().conditions.includes('Escudo'));
  assert.equal(ch().slotsUsed![0], 1);
  assert.equal(c.pending, undefined);
});

test('sin usar la reacción el golpe entra igual, y «nunca» deja de preguntar', () => {
  const { c, go, lia, swing, answer } = table();
  go({ type: 'combat/next' });
  go(swing());
  answer(null, 'nunca');
  // Reprensión infernal se ofrece después del daño
  assert.equal(c.pending!.key, 'respuesta');
  answer(null, 'nunca');
  assert.ok(lia().hp < 60);
  assert.ok(!lia().turn!.reaction);
  go({ type: 'turn/spend', tokenId: c.combat.turnTokenId!, what: 'action', used: false });
  const hp = lia().hp;
  go(swing());
  assert.equal(c.pending, undefined);
  assert.ok(lia().hp < hp);
});

test('los dados no cambian mientras se espera', () => {
  const { c, box, go, lia, swing, answer } = table();
  go({ type: 'combat/next' });
  box.dice = (n) => (n === 20 ? 11 : 1);
  go(swing());
  assert.match(c.pending!.text, /17 contra tu CA 13/);
  box.dice = () => 1; // si se volviera a tirar, sería una pifia
  answer(null, 'nunca');
  answer(null);
  assert.ok(lia().hp < 60);
});

test('Reprensión infernal quema a quien te golpea', () => {
  const { c, go, foe, swing, answer } = table();
  go({ type: 'combat/next' });
  go(swing());
  answer(null);
  answer('reprension');
  assert.ok(foe().hp < 300);
  assert.equal(c.pending, undefined);
});

test('ataque de oportunidad: golpea antes de que se aleje y gasta la reacción', () => {
  const { c, go, lia, foe, answer } = table('srd-ogro', { spells: [] });
  go({ type: 'token/move', id: lia().id, x: 5, y: 9 }, ana);
  assert.equal(c.pending!.owner, '');
  assert.equal(viewFor(c, ana, []).ask!.mine, false);
  answer(c.pending!.options[0].id, undefined, gm);
  assert.ok(lia().hp < 60 && foe().turn!.reaction);
  assert.deepEqual([lia().x, lia().y], [5, 9]);
  assert.equal(lia().turn!.undo, undefined);
  // Ya no tiene reacción: el siguiente paso no pregunta
  go({ type: 'token/move', id: lia().id, x: 5, y: 10 }, ana);
  assert.equal(c.pending, undefined);
});

test('retirarse evita la oportunidad; pasar de largo la provoca', () => {
  const a = table('srd-ogro', { spells: [] });
  a.go({ type: 'turn/act', tokenId: a.lia().id, act: 'retirada' }, ana);
  a.go({ type: 'token/move', id: a.lia().id, x: 5, y: 9 }, ana);
  assert.equal(a.c.pending, undefined);
  // Sale fuera de alcance, pasa al lado del ogro y sigue
  const b = table('srd-ogro', { spells: [] }, { x: 8, y: 6 });
  b.go({ type: 'token/move', id: b.lia().id, x: 11, y: 5 }, ana);
  assert.equal(b.c.pending!.key, 'oportunidad');
});

test('Contrahechizo corta el conjuro de un rival', () => {
  const { c, go, foe, lia, answer, said } = table('srd-mago', {}, { x: 12, y: 5 });
  const book = monsterCaster(findMonster([], 'srd-mago')!, foe())!;
  assert.ok(book.spells!.some((s) => s.id === 'bola-de-fuego') && book.fixed!.dc === 14);
  go({ type: 'combat/next' });
  go({ type: 'spell/cast', characterId: '', tokenId: foe().id, spellId: 'bola-de-fuego', slot: 3, targets: [lia().id], at: { x: 5.5, y: 5.5 } });
  assert.equal(c.pending!.key, 'contrahechizo');
  answer('3');
  assert.equal(lia().hp, 60);
  assert.ok(said(/lo interrumpen/));
  assert.equal(foe().spent!.n3, 1);
  // El mago también puede contrarrestar los de Lía
  go({ type: 'combat/next' });
  go({ type: 'spell/cast', characterId: c.characters[0].id, spellId: 'bola-de-fuego', slot: 4, targets: [foe().id], at: { x: 12.5, y: 5.5 } }, ana);
  assert.equal(c.pending!.owner, '');
  assert.match(c.pending!.options[0].text, /CD 14/);
});

test('Absorber elementos reduce el daño de un área', () => {
  const { c, go, lia, foe, answer } = table('srd-mago', { spells: [{ id: 'absorber-elementos' }] }, { x: 12, y: 5 });
  go({ type: 'combat/next' });
  go({ type: 'spell/cast', characterId: '', tokenId: foe().id, spellId: 'bola-de-fuego', slot: 3, targets: [lia().id], at: { x: 5.5, y: 5.5 } });
  assert.equal(c.pending!.key, 'absorber');
  answer('si');
  assert.equal(lia().hp, 60 - 40); // 8 dados de 10 → 80, la mitad
  assert.ok(lia().conditions.includes('Carga elemental'));
});

test('Espíritus guardianes: sigue a quien lo lanza, frena y daña al entrar o empezar el turno dentro', () => {
  const { c, go, lia, foe, cast, said } = table('srd-ogro', {}, { x: 7, y: 5 });
  go(cast('espiritus-guardianes', { slot: 3 }), ana);
  const e = () => c.effects![0];
  assert.ok(e().zone!.follow && lia().conditions.includes('Concentración'));
  assert.equal(foe().hp, 300); // lanzarlo no daña a nadie
  go({ type: 'token/move', id: lia().id, x: 5, y: 6 }, ana);
  assert.deepEqual(e().zone!.at, { x: 5.5, y: 6.5 }); // el aura va con ella
  assert.equal(foe().hp, 300); // y acercarla tampoco
  go({ type: 'combat/next' }); // empieza el turno del ogro dentro
  const hp = foe().hp;
  assert.ok(hp < 300 && said(/empieza su turno en Espíritus guardianes/));
  assert.equal(pathCost(c, foe(), 8, 5), 10); // media velocidad
  go({ type: 'token/move', id: foe().id, x: 8, y: 5 });
  assert.equal(foe().hp, hp); // una vez por turno
  go({ type: 'token/move', id: foe().id, x: 20, y: 5, force: true });
  go({ type: 'combat/next' });
  go({ type: 'combat/next' });
  assert.equal(foe().hp, hp); // fuera del área no pasa nada
  go({ type: 'token/move', id: foe().id, x: 13, y: 5 });
  go({ type: 'turn/act', tokenId: foe().id, act: 'esprintar' });
  go({ type: 'token/move', id: foe().id, x: 7, y: 5 });
  assert.ok(foe().hp < hp && said(/entra en Espíritus guardianes/));
  // Al perder la concentración se termina
  go({ type: 'token/update', id: lia().id, patch: { conditions: lia().conditions.filter((x) => x !== 'Concentración') } });
  assert.equal(c.effects, undefined);
});

test('zonas fijas: el muro de fuego quema al aparecer, al cruzarlo y al terminar el turno dentro', () => {
  const { c, go, foe, cast, said } = table('srd-ogro', {}, { x: 12, y: 5 });
  go(cast('muro-de-fuego', { slot: 4, at: { x: 12.5, y: 5.5 }, targets: [] }), ana);
  assert.equal(c.effects![0].zone!.cells.length, 12);
  const hp = foe().hp;
  assert.ok(hp < 300);
  go({ type: 'combat/next' });
  go({ type: 'combat/next' });
  assert.ok(foe().hp < hp && said(/termina su turno en Muro de fuego/));
});

test('Rayo lunar se mueve gastando la acción y no daña por pasarle por encima', () => {
  const { c, go, fails, foe, cast } = table('srd-ogro', {}, { x: 12, y: 5 });
  go(cast('rayo-lunar', { slot: 2, at: { x: 15, y: 15 }, targets: [] }), ana);
  const id = c.effects![0].id;
  fails({ type: 'effect/use', id, at: { x: 13, y: 6 } }, /ya gastó su acción/, ana);
  go({ type: 'combat/next' });
  go({ type: 'combat/next' });
  fails({ type: 'effect/use', id, at: { x: 38, y: 38 } }, /llega a 60/, ana);
  go({ type: 'effect/use', id, at: { x: 13, y: 6 } }, ana);
  assert.equal(foe().hp, 300);
  go({ type: 'combat/next' });
  assert.ok(foe().hp < 300);
});

test('Arma espiritual vuelve a atacar como acción adicional y Marca del cazador suma 1d6', () => {
  const { c, go, fails, foe, lia, cast } = table('srd-ogro');
  go(cast('arma-espiritual', { slot: 2, targets: [foe().id] }), ana);
  const use: Action = { type: 'effect/use', id: c.effects![0].id, targets: [foe().id] };
  fails(use, /acción adicional/, ana);
  go({ type: 'combat/next' });
  go({ type: 'combat/next' });
  const hp = foe().hp;
  go(use, ana);
  assert.ok(foe().hp < hp);
  const two = table('srd-ogro');
  two.go(two.cast('marca-del-cazador', { slot: 1, targets: [two.foe().id] }), ana);
  two.go({ type: 'turn/attack', tokenId: two.lia().id, attack: 'daga', targetId: two.foe().id, as: 'accion' }, ana);
  assert.equal(two.foe().hp, 300 - 22); // 1d4+2 → 12, y 1d6 → 10
  assert.ok(lia());
});

test('invocar: aparecen con dueño, bando, iniciativa y se van con la concentración', () => {
  const { c, go, lia, foe, cast } = table('srd-ogro', {}, { x: 14, y: 14 });
  go(cast('invocar-animales', { slot: 3, at: { x: 7.5, y: 5.5 }, pick: 2 }), ana);
  const pets = () => c.tokens.filter((t) => t.summon);
  assert.equal(pets().length, 2);
  assert.ok(pets().every((t) => t.owner === 'Ana' && t.ally && t.initiative === pets()[0].initiative));
  // El jugador ve los PG de sus lobos, no los del ogro
  const view = viewFor(c, ana, []);
  assert.ok(view.tokens.filter((t) => t.summon).every((t) => t.maxHp > 0) && view.tokens.find((t) => t.id === foe().id)!.maxHp === -1);
  go({ type: 'token/damage', id: pets()[0].id, amount: 500 });
  assert.equal(pets().length, 1);
  go({ type: 'token/update', id: lia().id, patch: { conditions: [] } });
  assert.equal(pets().length, 0);
});

test('cada cosa con su costo', () => {
  const { go, fails, lia, foe, cast } = table('srd-ogro');
  fails(cast('escudo', { slot: 1 }), /es una reacción/, ana);
  const hit: Action = { type: 'turn/attack', tokenId: lia().id, attack: 'daga', targetId: foe().id, as: 'accion' };
  fails({ ...hit, as: 'reaccion' }, /Preparar/, ana);
  go(hit, ana);
  fails({ ...hit, as: 'adicional', attack: 'desarmado' }, /arma ligera/, ana); // no es monje
  go({ ...hit, as: 'adicional' }, ana); // la daga es ligera
  // Preparar sí permite atacar con la reacción
  const b = table('srd-ogro', { spells: [] });
  b.go({ type: 'turn/act', tokenId: b.lia().id, act: 'preparar' }, ana);
  b.go({ type: 'combat/next' });
  b.go({ ...hit, tokenId: b.lia().id, targetId: b.foe().id, as: 'reaccion' }, ana);
  assert.ok(b.foe().hp < 300 && b.lia().turn!.reaction);
});

test('Inmovilizar persona repite la salvación, Acelerar da un golpe más y Silencio calla', () => {
  const { c, box, go, foe, cast, said } = table('srd-ogro');
  box.dice = (n) => (n === 20 ? 2 : 1);
  go(cast('inmovilizar-persona', { slot: 2, targets: [foe().id] }), ana);
  assert.ok(foe().conditions.includes('Paralizado'));
  go({ type: 'combat/next' });
  box.dice = () => 20;
  go({ type: 'combat/next' });
  assert.ok(!foe().conditions.includes('Paralizado') && said(/repite la salvación/));
  assert.equal(c.effects, undefined);

  const a = table('srd-ogro');
  a.go(a.cast('acelerar', { slot: 3, targets: [a.lia().id] }), ana);
  a.go({ type: 'combat/next' });
  a.go({ type: 'combat/next' });
  assert.equal(movementLeft(a.c, a.lia()), 60);
  const hit: Action = { type: 'turn/attack', tokenId: a.lia().id, attack: 'daga', targetId: a.foe().id, as: 'accion' };
  a.go(hit, ana);
  a.fails({ type: 'spell/cast', characterId: a.c.characters[0].id, spellId: 'bola-de-fuego', slot: 3, at: { x: 20, y: 5 }, targets: [] }, /Acelerar/, ana);
  a.go(hit, ana);
  a.fails(hit, /ya gastó su acción/, ana);

  const s = table('srd-mago', {}, { x: 12, y: 5 });
  s.go(s.cast('silencio', { slot: 2, at: { x: 12, y: 5 }, targets: [] }), ana);
  s.answer(null, undefined, gm); // el mago podría contrarrestarlo
  s.go({ type: 'combat/next' });
  s.fails({ type: 'spell/cast', characterId: '', tokenId: s.foe().id, spellId: 'descarga-fuego', targets: [s.lia().id] }, /Silencio/);
});

test('aliento con recarga: salvación, daño en el cono y no se repite hasta recargar', () => {
  const { c, box, go, fails, lia, foe } = table('srd-mephit-de-hielo', { spells: [] });
  go({ type: 'combat/next' });
  const breath: Action = { type: 'turn/act', tokenId: foe().id, act: `m:${findMonster([], 'srd-mephit-de-hielo')!.actions.find((a) => /Aliento/.test(a.name))!.name}`, targets: [lia().id], at: { x: 5.5, y: 5.5 } };
  go(breath);
  assert.ok(lia().hp < 60);
  go({ type: 'turn/spend', tokenId: foe().id, what: 'action', used: false });
  fails(breath, /no se recargó/);
  box.dice = () => 6;
  go({ type: 'combat/next' });
  go({ type: 'combat/next' });
  go(breath);
  assert.equal(c.pending, undefined);
});

test('la biblioteca es coherente: zonas con área, invocaciones que existen y dados que se pueden tirar', () => {
  const m = hero();
  for (const s of SPELLS) {
    if (s.zone) assert.ok(s.concentration || s.rounds, s.id);
    if (s.use) assert.ok(s.concentration || s.rounds, s.id);
    for (const o of s.summon ?? []) assert.ok(findMonster([], o.monster), `${s.id}: ${o.monster}`);
    if (s.damage) assert.match(spellDice(s, Math.max(1, s.level), m), /^\d+(d\d+|$)/, s.id);
  }
  // Los importados con otro nombre usan las reglas de la biblioteca
  assert.equal(spellOf({ id: 'demo-x', data: { ...SPELLS[0], id: 'demo-x', name: 'Bendición' } })!.id, 'bendecir');
});
