import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, newCampaign, ActionError } from './reducer.ts';
import { COPY_BOOKMARK, readPage } from '../shared/nivel20Page.ts';
import { attackWarnings, readPasted, sheetLink, sheetPart, sheetPortrait } from '../shared/nivel20.ts';
import type { Action, Character } from '../shared/types.ts';
import { defaultAbilities } from '../shared/rules.ts';
import { attacksPerAction, monsterOf } from '../shared/turns.ts';
import { featuresOf, resourcesOf } from '../shared/features.ts';

const gm = { name: 'DM', isGm: true };
const ana = { name: 'Ana', isGm: false };
const rng = () => 10;

const monk = (over: Partial<Character> = {}): Character => ({
  id: '', name: 'Sara', player: 'Ana', race: 'Semielfo', className: 'Monje', subclass: 'Camino de la mano abierta', level: 8, ac: 18, maxHp: 70, hp: 70, tempHp: 0,
  speed: 45, abilities: { ...defaultAbilities(), dex: 18, wis: 18 }, saveProficiencies: ['dex'], attacks: [], color: '#5fa8ff', imageUrl: '', notes: '', updatedAt: 0, ...over,
});

/** Combate con Sara (primera en actuar) y un ogro pegado a ella. */
function fight(over: Partial<Character> = {}) {
  const c = newCampaign('Turnos', '');
  const go = (a: Action, who = gm, r = rng) => applyAction(c, a, who, r);
  const fails = (a: Action, why: RegExp, who = gm) => assert.throws(() => applyAction(c, a, who, rng), (e) => e instanceof ActionError && why.test(e.message));
  go({ type: 'character/upsert', character: monk(over) });
  go({ type: 'token/addCharacter', characterId: c.characters[0].id });
  go({ type: 'token/addMonster', monsterId: 'srd-ogro' });
  const [sara, ogro] = c.tokens;
  Object.assign(sara, { x: 5, y: 5, initiative: 20 });
  Object.assign(ogro, { x: 6, y: 5, initiative: 10, hp: 500, maxHp: 500 });
  go({ type: 'combat/start' });
  return { c, go, fails, sara, ogro, ch: c.characters[0] };
}

test('la acción da sus ataques y después no hay más', () => {
  const { go, fails, sara, ogro } = fight();
  const hit: Action = { type: 'turn/attack', tokenId: sara.id, attack: 'desarmado', targetId: ogro.id, as: 'accion' };
  const bonus: Action = { ...hit, as: 'adicional' };
  fails(bonus, /exige haber atacado/);
  go(hit, gm);
  assert.ok(ogro.hp < 500);
  go(hit); // Ataque adicional del monje de nivel 5+
  fails(hit, /ya gastó su acción/);
  go(bonus);
  fails(bonus, /ya gastó su acción adicional/);
  // Tampoco puede hacer otra cosa con la acción
  fails({ type: 'turn/act', tokenId: sara.id, act: 'esprintar' }, /ya gastó su acción/);
});

test('la reacción se gasta una vez y vuelve al empezar el turno propio', () => {
  const { go, fails, sara, ogro } = fight();
  const op: Action = { type: 'turn/attack', tokenId: ogro.id, attack: monsterOf({ monsters: [] }, ogro)!.actions.find((a) => a.toHit !== undefined)!.name, targetId: sara.id, as: 'reaccion' };
  fails({ ...op, as: 'accion' }, /No es el turno/);
  go(op);
  fails(op, /ya gastó su reacción/);
  go({ type: 'combat/next' });
  go(op);
  // El DM puede devolver un recurso; un jugador no
  fails({ type: 'turn/spend', tokenId: sara.id, what: 'action', used: false }, /Dungeon Master/, ana);
  go({ type: 'turn/spend', tokenId: ogro.id, what: 'reaction', used: false });
  go(op);
});

test('el movimiento no pasa de la velocidad y se puede deshacer', () => {
  const { go, fails, sara, ogro, c } = fight();
  fails({ type: 'token/move', id: ogro.id, x: 8, y: 5 }, /No es el turno/);
  go({ type: 'token/move', id: sara.id, x: 5, y: 10 }, ana); // 25 pies
  // El ogro puede golpear antes de que se aleje: el movimiento espera la respuesta del DM
  assert.match(c.pending!.text, /se aleja de Ogro sin retirarse/);
  assert.deepEqual([sara.x, sara.y], [5, 5]);
  go({ type: 'reaction/answer', id: c.pending!.id, option: null, auto: 'nunca' });
  assert.deepEqual([sara.x, sara.y], [5, 10]);
  fails({ type: 'token/move', id: sara.id, x: 5, y: 15 }, /quedan 20/, ana);
  go({ type: 'turn/undoMove', tokenId: sara.id }, ana);
  assert.deepEqual([sara.x, sara.y, sara.turn!.moved], [5, 5, 0]);
  fails({ type: 'token/move', id: sara.id, x: 6, y: 6 }, /la ocupa Ogro/);
  go({ type: 'turn/act', tokenId: sara.id, act: 'esprintar' });
  go({ type: 'token/move', id: sara.id, x: 5, y: 18 }); // 65 de 90
  // Recolocar es cosa del DM y no gasta movimiento
  go({ type: 'token/move', id: ogro.id, x: 20, y: 5, force: true });
  assert.equal(ogro.x, 20);
  go({ type: 'token/move', id: sara.id, x: 0, y: 0, force: true }, gm);
  assert.equal(sara.turn!.moved, 65);
  // Derribado se arrastra al doble; agarrado no se mueve
  sara.conditions.push('Derribado');
  fails({ type: 'token/move', id: sara.id, x: 3, y: 0 }, /arrastrándose/);
  sara.conditions = ['Agarrado'];
  fails({ type: 'token/move', id: sara.id, x: 1, y: 0 }, /no puede moverse/);
});

test('modo libre y fuera de combate: sin límites', () => {
  const { go, sara, ogro } = fight();
  go({ type: 'combat/free', free: true });
  for (let i = 0; i < 5; i++) go({ type: 'turn/attack', tokenId: sara.id, attack: 'desarmado', targetId: ogro.id, as: 'accion' });
  go({ type: 'token/move', id: ogro.id, x: 25, y: 15 });
  go({ type: 'combat/end' });
  assert.equal(sara.turn, undefined);
  go({ type: 'token/move', id: sara.id, x: 29, y: 19 });
});

test('ki: ráfaga de golpes, límites del recurso y descanso corto', () => {
  const { go, fails, sara, ogro, ch, c } = fight();
  const flurry: Action = { type: 'feature/use', characterId: ch.id, feature: 'Ráfaga de golpes' };
  const hit: Action = { type: 'turn/attack', tokenId: sara.id, attack: 'desarmado', targetId: ogro.id, as: 'accion' };
  fails(flurry, /exige haber atacado/);
  go(hit);
  go(flurry);
  assert.equal(ch.resUsed!.ki, 1);
  go({ ...hit, as: 'adicional' });
  go({ ...hit, as: 'adicional' });
  fails({ ...hit, as: 'adicional' }, /acción adicional/);
  fails({ type: 'feature/use', characterId: ch.id, feature: 'Defensa paciente' }, /acción adicional/);
  // Golpe aturdidor: CON 10+3 contra CD 15
  go({ type: 'feature/use', characterId: ch.id, feature: 'Golpe aturdidor', targets: [ogro.id] });
  assert.ok(ogro.conditions.includes('Aturdido'));
  // Guardar la ficha no devuelve el ki; gastar de más no se puede
  go({ type: 'character/upsert', character: { ...ch, resUsed: {} } });
  assert.equal(c.characters[0].resUsed!.ki, 2);
  go({ type: 'resource/set', characterId: ch.id, resource: 'ki', used: 8 });
  fails({ type: 'feature/use', characterId: ch.id, feature: 'Golpe aturdidor', targets: [ogro.id] }, /No quedan usos/);
  fails({ type: 'character/rest', characterId: ch.id, kind: 'corto' }, /en medio de un combate/);
  go({ type: 'combat/end' });
  sara.hp = 20;
  ch.hp = 20;
  go({ type: 'character/rest', characterId: ch.id, kind: 'corto', dice: 2 });
  assert.equal(c.characters[0].resUsed!.ki, undefined);
  assert.equal(c.characters[0].resUsed!.dados, 2);
  assert.ok(c.characters[0].hp > 20);
});

test('conjuros: una acción, preparados, alcance y regla de la acción adicional', () => {
  const spells = [{ id: 'proyectil-magico' }, { id: 'descarga-fuego' }, { id: 'palabra-de-curacion' }, { id: 'curar-heridas', prepared: false }, { id: 'ola-atronadora' }];
  const { go, fails, sara, ogro, ch } = fight({ className: 'Mago', subclass: '', spells, slots: [4] });
  const cast = (spellId: string, targets: string[]): Action => ({ type: 'spell/cast', characterId: ch.id, spellId, targets });
  fails(cast('curar-heridas', [sara.id]), /no está preparado/);
  go(cast('palabra-de-curacion', [sara.id]));
  fails(cast('proyectil-magico', [ogro.id]), /solo puede lanzar trucos/);
  assert.equal(ch.slotsUsed![0], 1);
  go(cast('descarga-fuego', [ogro.id]));
  fails(cast('descarga-fuego', [ogro.id]), /ya gastó su acción/);
  go({ type: 'combat/next' });
  fails(cast('proyectil-magico', [ogro.id]), /No es el turno/);
  go({ type: 'combat/next' });
  ogro.x = 15;
  fails(cast('ola-atronadora', [ogro.id]), /llega a 15/);
});

test('rasgos automáticos por clase y ataques por acción', () => {
  const g = monk({ className: 'Guerrero 11 / Mago 2', level: 13, subclass: 'Campeón', race: 'Semiorco' });
  assert.equal(attacksPerAction(g, undefined), 3);
  const names = featuresOf(g).map((f) => f.name);
  for (const n of ['Oleada de acción', 'Crítico mejorado', 'Recuperación arcana', 'Aguante incansable']) assert.ok(names.includes(n), n);
  assert.ok(!names.includes('Maestría con conjuros'));
  assert.deepEqual(resourcesOf(monk()).map((r) => [r.id, r.total]), [['ki', 8], ['integridad', 1]]);
  // «Defensa sin armadura» es la de su propia clase
  assert.match(featuresOf(monk({ features: [{ name: 'Defensa sin armadura', source: 'Monje' }] }))[0].text, /SAB/);
});

const edit = (cat: string, f: string, v: string, title = '') => `<a href="/x/edit_custom?category=${cat}&amp;current_value=${v}&amp;field=${f}&amp;title=x"><i title="${title}"></i></a>`;
const row = (id: number, name: string, lv: string, button: string, tail = '') =>
  `<a data-floating="true" data-floating-title="${name}" data-spell-id="${id}" class="spell-row"><button class='btn btn-toggle button-prepare${button}'></button><div class='xcol-md-1 xhidden-sm-down'>${lv}</div><div class='row xhidden-sm-down'><div class='a'>Evocación</div><div>1 acción</div><div>Concentración 1 minuto</div><div>60 pies</div><div>V</div></div><div class='row xhidden-md-up'></div><div style='padding-top: 5px'>Cada criatura en un radio de 10 pies hace una salvación de Destreza; recibe 3d6 puntos de daño por frío, o la mitad.</div>${tail}</a>`;

test('importar de Nivel20: la página completa que copia el favorito', () => {
  assert.equal(readPage('<html>verificación</html>'), null);
  assert.doesNotThrow(() => new Function(decodeURIComponent(COPY_BOOKMARK.slice('javascript:'.length))));
  const copied = '<a href="https://nivel20.com/games/dnd-5/characters/123-vera/edit"><img src="https://nivel20.com/images/5/medium-9ec.png?179"></a>';
  assert.deepEqual([sheetLink(copied), sheetPortrait(copied)], ['https://nivel20.com/games/dnd-5/characters/123-vera', 'https://nivel20.com/images/5/medium-9ec.png?179']);
  const abilities = { str: 8, dex: 18, con: 10, int: 10, wis: 10, cha: 10 };
  const atk = (toHit: number) => [{ id: 'a', name: 'Daga', toHit, damage: '1d4', damageType: '' }];
  assert.match(attackWarnings(atk(2), abilities, 3)[0], /Daga \(\+2\).*\+7/);
  assert.deepEqual(attackWarnings(atk(7), abilities, 3), []);
  const html = `<h1 class='content-header-title mb-0'>Vera &amp; Co</h1>${edit('abilities', 'fue', '8')}${edit('abilities', 'int', '18')}${edit('info', 'race', 'Alto+elfo')}
${edit('static', 'hit_points', '38')}${edit('static', 'armor_normal', '15')}${edit('static', 'speed', '%3Cspan+data-value%3D%2235%22%3E35%3C%2Fspan%3E')}${edit('saving_throws', 'int', '7', 'Competencia')}${edit('saving_throws', 'fue', '-1', 'Sin competencia')}
${edit('skills', 'arcanos', '10', 'Pericia')}${edit('skills', 'historia', '7').replace('<i ', '<i class="proficiency-icon fa fa-circle" ')}${edit('skills', 'sigilo', '2').replace('<i ', '<i class="proficiency-icon fa fa-circle-o" ')}
<span>Ataques</span><table><tbody><tr><td>Daga</td><td><span>+5</span></td><td><span>1d4 +2 perforante</span></td></tr></tbody></table>
<div class='feats-group'><a href="/games/dnd-5/races/alto-elfo">Alto elfo</a><div data-static-floating="true" data-floating-title="Trance" data-floating-content="x"></div></div>
<div class='feats-group'><a href="/games/dnd-5/professions/mago"><div><img/></div>Mago</a>Nivel 5 <a data-floating="true" data-floating-title="Recuperación arcana" href="/games/dnd-5/profession_traits/1"></a></div>
${row(1, 'Bola de fuego', 'Nv. 3', ' active')}${row(2, 'Aguanieve rara', 'Nv. 2', '')}${row(3, 'Escudo', 'Nv. 1', '', '<p>Mago: Conjuros de escuela</p>')}`;
  // Al guardar la «página completa» el navegador pone comillas dobles en todo
  assert.deepEqual(readPage(html.replace(/='([^']*)'/g, '="$1"')), readPage(html));
  const { character: p } = readPage(html + row(1, 'Bola de fuego', 'Nv. 3', ' active'))!;
  assert.equal(p.name, 'Vera & Co');
  assert.deepEqual([p.race, p.className, p.level, p.maxHp, p.ac, p.speed, p.abilities.int], ['Alto elfo', 'Mago', 5, 38, 15, 35, 18]);
  assert.deepEqual(p.saveProficiencies, ['int']);
  assert.deepEqual(p.skills, { arcanos: 2, historia: 1 });
  assert.deepEqual([p.attacks[0].toHit, p.attacks[0].damage, p.attacks[0].damageType], [5, '1d4+2', 'perforante']);
  assert.deepEqual(p.features!.map((f) => f.name), ['Trance', 'Recuperación arcana']);
  assert.deepEqual(p.slots!.slice(0, 3), [4, 3, 2]);
  const [bola, rara, escudo] = p.spells!;
  assert.equal(bola.id, 'bola-de-fuego');
  assert.equal(rara.prepared, false);
  assert.deepEqual([rara.data!.save, rara.data!.damage, rara.data!.damageType, rara.data!.radius, rara.data!.target], ['dex', '3d6', 'frío', 10, 'many']);
  assert.deepEqual([escudo.always, escudo.prepared], [true, undefined]);
});

test('importar de Nivel20: ficha copiada y pegada', () => {
  const head = 'Inicio\nPERSONAJES\n VERA\n\t\nVera\nAlto elfo Mago 5\nLa mesa | Nivel 5\n \nInformación\nRasgos\nConjuros\nAcciones\n';
  const info = `${head} CARACTERÍSTICAS
FUE\n-1\n8\nDES\n14\n+2\nCON\n+1\n12\nINT\n+4\n18\nSAB\n0\n10\nCAR\n0\n10
PUNTOS\n27\nDE GOLPE\nINICIATIVA\n+2\nVELOCIDAD\n35\nPIES\nCLASE DE\n15\nARMADURA\nBONIF.\n+3\nCOMPETENCIA
 TIRADAS DE SALVACIÓN\nNombre\nTotal\nFuerza (Fue)\n-1\nInteligencia (Int)\n+7\nSabiduría (Sab)\n+3
 ATAQUES\nNombre\tBonif\tDaño\nDaga\t+5\t1d4 +2 perforante
 HABILIDADES\nArcanos (Int)\n+10\nHistoria (Int)\n+7\nSigilo (Des)\n+2\nVer más\nAviso legal`;
  const magic = `${head} MAGO\nCONJUROS\n9\nPREPARADOS\nESPACIOS DE CONJURO POR NIVEL\n4\nNIVEL 1\n3\nNIVEL 2\n2\nNIVEL 3\n-\nNIVEL 4\nListado de conjuros
 Bola de fuego\nNv. 3\nEvocación\n1 acción\nInstantáneo\nV, S, M\nUna explosión.
 Escudo\nNv. 1\nAbjuración\n1 reacción\n1 asalto\nV, S\nUna barrera.\n Mago: Conjuros de Escuela
 Aguanieve rara\nNv. 2\nEvocación\n1 acción\nConcentración 1 minuto\nV\nCada criatura en un radio de 10 pies hace una salvación de Destreza; recibe 3d6 puntos de daño por frío, o la mitad.\nVer más`;
  const feats = `${head} RASGOS\n Alto elfo\nLos altos elfos tienen una mente aguda y dominan al menos los rudimentos de la magia.\n
Trance\nLos elfos no necesitan dormir: meditan profundamente durante 4 horas al día.
 Mago Nivel 5\nEruditos supremos de la magia, capaces de alterar la realidad con sus conjuros.\n
Recuperación arcana\nUna vez al día, durante un descanso corto, recuperas espacios de conjuro gastados.
 Escuela de evocación\nConcentras tu estudio en la magia que crea efectos elementales poderosos.\n
Esculpir conjuros\nCreas zonas seguras dentro de tus conjuros de evocación para proteger a otros.\nVer más`;
  assert.deepEqual([info, magic, feats, 'hola'].map(sheetPart), ['info', 'magic', 'feats', null]);
  assert.equal(readPasted([magic]), null);
  assert.deepEqual(readPasted([info])!.missing, ['magic', 'feats']);
  const { character: p, missing } = readPasted([info, magic, feats])!;
  assert.deepEqual(missing, []);
  assert.deepEqual([p.name, p.race, p.className, p.subclass, p.level, p.maxHp, p.ac, p.speed], ['Vera', 'Alto elfo', 'Mago', 'Escuela de evocación', 5, 27, 15, 35]);
  assert.deepEqual(p.abilities, { str: 8, dex: 14, con: 12, int: 18, wis: 10, cha: 10 });
  assert.deepEqual([p.saveProficiencies, p.skills], [['int', 'wis'], { arcanos: 2, historia: 1 }]);
  assert.deepEqual(p.attacks.map((a) => [a.name, a.toHit, a.damage, a.damageType]), [['Daga', 5, '1d4+2', 'perforante']]);
  assert.deepEqual([p.preparedMax, p.slots!.slice(0, 4)], [9, [4, 3, 2, 0]]);
  assert.deepEqual(p.spells!.map((s) => [s.id, s.always]), [['bola-de-fuego', undefined], ['escudo', true], ['n20-aguanieve-rara', undefined]]);
  assert.deepEqual([p.spells![2].data!.save, p.spells![2].data!.damage, p.spells![2].data!.range], ['dex', '3d6', 60]);
  assert.deepEqual(p.features!.map((f) => [f.name, f.source]), [['Trance', 'Alto elfo'], ['Recuperación arcana', 'Mago'], ['Esculpir conjuros', 'Escuela de evocación']]);
});
