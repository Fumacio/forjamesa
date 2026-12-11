import test from 'node:test';
import assert from 'node:assert/strict';
import { monsterLook } from './monsterLook.ts';

test('el aspecto de una criatura personalizada se deduce de su nombre', () => {
  assert.equal(monsterLook('abc', 'Ogro acorazado 2'), 'ogro');
  assert.equal(monsterLook('abc', 'Drow de élite'), 'drow');
  assert.equal(monsterLook('abc', 'Sacerdote oscuro'), 'sectario');
  assert.equal(monsterLook('abc', 'Capitán bandido'), 'capitan-bandido');
  assert.equal(monsterLook('abc', 'Cosa rara'), 'abc');
  assert.equal(monsterLook('srd-lobo', 'Ogro disfrazado'), 'lobo');
});
