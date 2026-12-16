import { cleanLook } from '../shared/miniLook.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, newCampaign, ActionError } from './reducer.ts';
import type { Character } from '../shared/types.ts';
import { defaultAbilities } from '../shared/rules.ts';
import { classLevels, defaultSlots, raceInfo } from '../shared/classes.ts';
import { resourcesOf } from '../shared/features.ts';
import { applyHomebrew, attackFor, type HbWeapon } from '../shared/homebrew.ts';

const gm = { name: 'DM', isGm: true };
const ana = { name: 'Ana', isGm: false };
const leo = { name: 'Leo', isGm: false };
const rng = () => 10;

const hero = (over: Partial<Character> = {}): Character => ({
  id: '', name: 'Kira', player: 'Ana', race: 'Humano', className: 'Guerrero', level: 5, ac: 15, maxHp: 40, hp: 40, tempHp: 0,
  speed: 30, abilities: { ...defaultAbilities(), str: 16, dex: 14 }, saveProficiencies: [], attacks: [], color: '#5fa8ff', imageUrl: '', notes: '', updatedAt: 0, ...over,
});

test('el Taller guarda entradas limpias y solo su autor o el DM las cambian', () => {
  const c = newCampaign('Taller', '');
  applyAction(c, { type: 'homebrew/save', kind: 'weapons', entry: { name: 'Hoja lunar', damage: '1d10', damageType: 'radiante', ability: 'finesse', bonus: 1, style: 'daga', evil: 'x' } }, ana, rng);
  const w = c.homebrew!.weapons[0];
  assert.equal(w.author, 'Ana');
  assert.equal(w.damage, '1d10');
  assert.equal((w as unknown as Record<string, unknown>).evil, undefined);
  assert.throws(() => applyAction(c, { type: 'homebrew/save', kind: 'weapons', entry: { id: w.id, name: 'Robada' } }, leo, rng), ActionError);
  applyAction(c, { type: 'homebrew/save', kind: 'weapons', entry: { ...w, name: 'Hoja solar' } }, gm, rng);
  assert.equal(c.homebrew!.weapons[0].name, 'Hoja solar');
  assert.equal(c.homebrew!.weapons[0].author, 'Ana');
  assert.throws(() => applyAction(c, { type: 'homebrew/delete', kind: 'weapons', id: w.id }, leo, rng), ActionError);
  applyAction(c, { type: 'homebrew/delete', kind: 'weapons', id: w.id }, ana, rng);
  assert.equal(c.homebrew!.weapons.length, 0);
});

test('un arma del arsenal da su ataque con la mejor característica', () => {
  const w = { name: 'Hoja lunar', damage: '1d10', damageType: 'radiante', ability: 'finesse', bonus: 1 } as HbWeapon;
  const at = attackFor(w, hero(), 'a1');
  assert.equal(at.toHit, 3 + 3 + 1); // FUE +3, competencia +3, mágica +1
  assert.equal(at.damage, '1d10+4');
});

test('razas y clases propias entran en las reglas solo en su campaña', () => {
  const c = newCampaign('Taller', '');
  applyAction(c, { type: 'homebrew/save', kind: 'races', entry: { name: 'Elfo lunar', speed: 35, darkvision: 90, body: 'elfo', traits: [{ name: 'Luz de luna', text: 'Brillas.', uses: 2, rest: 'largo' }] } }, gm, rng);
  applyAction(c, { type: 'homebrew/save', kind: 'classes', entry: { name: 'Caballero rúnico', hitDie: 10, saves: ['str', 'con'], spellAbility: 'int', caster: 'medio', outfit: 'guerrero', features: [{ name: 'Runa de fuego', text: 'Como acción adicional…', level: 3, uses: 1, rest: 'corto' }, { name: 'Runa mayor', text: '', level: 9 }] } }, gm, rng);
  applyAction(c, { type: 'character/upsert', character: hero({ race: 'Elfo lunar', className: 'Caballero rúnico' }) }, gm, rng);
  const ch = c.characters[0];
  assert.equal(raceInfo(ch.race)?.body, 'elfo');
  assert.deepEqual(classLevels(ch), [{ name: 'caballero runico', level: 5 }]);
  assert.ok(defaultSlots(ch)[0] > 0);
  assert.deepEqual(resourcesOf(ch).map((r) => [r.name, r.total, r.rest]), [['Luz de luna', 2, 'largo'], ['Runa de fuego', 1, 'corto']]);
  // Otra campaña no las ve
  applyHomebrew(newCampaign('Otra', '').homebrew);
  assert.equal(raceInfo('Elfo lunar')?.hb, undefined);
  assert.deepEqual(classLevels({ className: 'Caballero rúnico', level: 5 }), []);
});

test('el aspecto de la mini admite armaduras, armas de D&D y dibujos subidos', () => {
  const ok = cleanLook({ armor: 'placas', armorColor: '#aabbcc', weapon: 'alabarda', offhand: 'daga', shield: '#7a4e2a', drawing: '/uploads/abcDEF123_-x.png' });
  assert.deepEqual(ok, { armor: 'placas', armorColor: '#aabbcc', weapon: 'alabarda', offhand: 'daga', shield: '#7a4e2a', drawing: '/uploads/abcDEF123_-x.png' });
  const bad = cleanLook({ armor: 'mithril', offhand: 'mandoble', drawing: 'https://otro.sitio/x.png', weapon: 'lanza' });
  assert.deepEqual(bad, { weapon: 'lanza' });
  assert.equal(cleanLook({ drawing: '/uploads/../../secreto.png' }), undefined);
});
