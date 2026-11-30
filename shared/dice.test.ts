import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roll, critDamage, DiceError } from './dice.ts';

const seq = (...vals: number[]) => {
  let i = 0;
  return () => vals[i++ % vals.length];
};

test('suma dados y modificadores', () => {
  const r = roll('2d6+3', seq(4, 5));
  assert.equal(r.total, 12);
  assert.equal(r.modifier, 3);
});

test('ventaja: 2d20kh1 se queda con el mayor', () => {
  const r = roll('2d20kh1+5', seq(7, 18));
  assert.equal(r.total, 23);
  assert.deepEqual(r.terms[0].kept, [18]);
});

test('desventaja y descarte del menor', () => {
  assert.equal(roll('2d20kl1', seq(7, 18)).total, 7);
  assert.equal(roll('4d6dl1', seq(1, 4, 5, 6)).total, 15);
});

test('detecta crítico y pifia', () => {
  assert.equal(roll('1d20+2', seq(20)).crit, 'hit');
  assert.equal(roll('1d20+2', seq(1)).crit, 'miss');
});

test('restas y d%', () => {
  assert.equal(roll('1d8-1d4-2', seq(6, 3)).total, 1);
  assert.equal(roll('d%', seq(42)).total, 42);
});

test('rechaza expresiones inválidas', () => {
  assert.throws(() => roll('hola'), DiceError);
  assert.throws(() => roll('1000d6'), DiceError);
  assert.throws(() => roll(''), DiceError);
});

test('daño crítico duplica dados', () => {
  assert.equal(critDamage('1d8+3'), '2d8+3');
  assert.equal(critDamage('2d6+1d4'), '4d6+2d4');
});
