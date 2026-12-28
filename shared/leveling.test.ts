import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Character } from './types.ts';
import { defaultAbilities } from './rules.ts';
import { applyLevel, planLevel } from './leveling.ts';

const pc = (over: Partial<Character> = {}): Character => ({
  id: 'a', name: 'Lía', player: 'Ana', race: 'Humano', className: 'Guerrero', level: 3, ac: 16, maxHp: 28, hp: 28, tempHp: 0, speed: 30,
  abilities: { ...defaultAbilities(), str: 17, con: 15 }, saveProficiencies: [], attacks: [{ id: 'e', name: 'Espada larga', toHit: 5, damage: '1d8+3', damageType: 'cortante' }],
  color: '#5fa8ff', imageUrl: '', notes: '', updatedAt: 0, subclass: 'Campeón', ...over,
});

test('nivel 4: las mejoras suben ataque, daño y la vida de todos los niveles', () => {
  const c = pc();
  const p = planLevel(c, 'guerrero');
  assert.equal(p.asi, true);
  const { patch } = applyLevel(c, p, { boost: ['str', 'con'] });
  assert.equal(patch.maxHp, 28 + 6 + 2 + 4);
  assert.deepEqual([patch.attacks![0].toHit, patch.attacks![0].damage], [6, '1d8+4']);
});

test('nivel 5: la competencia sube el ataque pero no el daño', () => {
  const c = pc({ level: 4 });
  const { patch } = applyLevel(c, planLevel(c, 'guerrero'), {});
  assert.deepEqual([patch.attacks![0].toHit, patch.attacks![0].damage], [6, '1d8+3']);
});

test('multiclase: escribe las dos clases y avisa del requisito', () => {
  const p = planLevel(pc(), 'mago');
  assert.equal(p.className, 'Guerrero 3 / Mago 1');
  assert.equal(p.missing.length, 1);
  assert.equal(p.cantrips, 3);
  assert.equal(p.spells, 6);
});

test('hechicero 2 → 3: un conjuro, metamagia y espacios de nivel 2', () => {
  const c = pc({ className: 'Hechicero', level: 2, subclass: 'Linaje dracónico', spells: [{ id: 'escudo' }] });
  const p = planLevel(c, 'hechicero');
  assert.deepEqual([p.spells, p.metamagic, p.spellLevel], [1, 2, 2]);
  const { patch } = applyLevel(c, p, { spells: ['paso-brumoso'], forget: 'escudo' });
  assert.deepEqual(patch.spells, [{ id: 'paso-brumoso' }]);
  assert.equal(patch.slots![1], 2);
});
