import test from 'node:test';
import assert from 'node:assert/strict';
import '../server/bestiary.ts';
import { roll as rollDice } from './dice.ts';
import { hasLook } from './monsterLook.ts';
import { crValue, findMonster, SRD_MONSTERS } from './srd.ts';
import { attackRange, attacksPerAction, speedOf } from './turns.ts';
import type { Token } from './types.ts';

const byName = (n: string) => SRD_MONSTERS.find((m) => m.name === n)!;

test('el bestiario trae todo el SRD, sin repetidos y con datos que se pueden tirar', () => {
  assert.equal(SRD_MONSTERS.length, 317);
  assert.equal(new Set(SRD_MONSTERS.map((m) => m.id)).size, 317);
  for (const m of SRD_MONSTERS) {
    assert.ok(Number.isFinite(crValue(m.cr)) && m.ac > 0 && m.hp > 0, m.name);
    rollDice(m.hpFormula, () => 1);
    for (const a of m.actions) if (a.damage) rollDice(a.damage, () => 1);
    assert.equal(new Set(m.actions.map((a) => a.name)).size, m.actions.length, `acciones repetidas en ${m.name}`);
  }
});

test('todas las criaturas tienen figura: ninguna cae en el aspecto genérico', () => {
  const generic = SRD_MONSTERS.filter((m) => !hasLook(m.id, m.name));
  assert.deepEqual(generic.map((m) => m.name), []);
});

test('ataques por turno, alcance y velocidad salen del texto oficial', () => {
  assert.equal(attacksPerAction(undefined, byName('Dragón rojo adulto')), 3);
  assert.equal(attacksPerAction(undefined, byName('Hidra')), 5);
  assert.equal(attacksPerAction(undefined, byName('Momia')), 1);
  assert.equal(attacksPerAction(undefined, byName('Hombre lobo')), 2);
  const tail = byName('Dragón rojo adulto').actions.find((a) => a.name === 'Cola')!;
  assert.deepEqual(attackRange(tail), { reach: 15, max: 15 });
  const at = (n: string) => speedOf({ characters: [], monsters: [] }, { kind: 'monster', refId: byName(n).id, conditions: [], hp: 5, maxHp: 5 } as unknown as Token);
  assert.equal(at('Águila'), 60); // vuela
  assert.equal(at('Aparición'), 60); // no camina
  assert.equal(at('Caballito de mar'), 20); // solo nada
  assert.equal(findMonster([], 'srd-lobo')?.name, 'Lobo');
});
