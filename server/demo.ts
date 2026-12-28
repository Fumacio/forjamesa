// Partida de demostración: una mesa propia y temporal para cada visita, con un combate listo para jugar.
import crypto from 'node:crypto';
import type { Campaign, Character, Monster } from '../shared/types.ts';
import type { Rng } from '../shared/dice.ts';
import { applyAction, newCampaign, type Actor } from './reducer.ts';
import template from './demo.json' with { type: 'json' };

const GM: Actor = { name: 'Dungeon Master', isGm: true };
const rng: Rng = (sides) => crypto.randomInt(1, sides + 1);

/** [id, x, y, iniciativa] */
const HEROES: [string, number, number, number][] = [
  ['farmo', 8, 11, 23], ['udo', 7, 10, 19], ['charlotte', 11, 10, 18], ['erkhazhurd', 4, 11, 17], ['sara', 8, 10, 15],
  ['hashiko', 10, 12, 13], ['gody', 6, 10, 11], ['tifon', 6, 12, 9], ['sauron', 7, 12, 6],
];
const ENEMIES: [string, number, number, number][] = [
  ['demo-drow', 7, 4, 21], ['demo-ogro', 7, 6, 14], ['demo-sacerdote', 8, 1, 12], ['demo-ogro', 10, 5, 8],
  ['srd-esqueleto', 4, 6, 16], ['srd-esqueleto', 13, 6, 10],
];

const INTRO = `Esta es una mesa de prueba: es solo tuya y se borra sola, así que toca lo que quieras.

El grupo llegó al fondo de la cripta. El sacerdote oscuro espera junto al altar, con un drow de élite, dos ogros y sus esqueletos.

Para empezar:
- Es el turno de Farmo. Elige un ataque o un conjuro en la barra de abajo y después toca a un enemigo.
- Arrastra las fichas para moverlas y termina el turno para seguir con el próximo.
- Cambia entre el mapa 2D y el 3D para ver las miniaturas.
- Abre Personajes para ver las hojas y cambiar el aspecto de cada uno.
- Con Invitar puedes sumar a otra persona mientras la mesa siga abierta.`;

export function demoCampaign(): Campaign {
  const c = newCampaign('Demo: Cripta del sacerdote oscuro', 'Mesa de prueba temporal con un combate listo para jugar.');
  const { characters, monsters } = structuredClone(template) as unknown as { characters: Character[]; monsters: Monster[] };
  c.characters = characters.map((x) => ({ ...x, updatedAt: c.createdAt }));
  c.monsters = monsters;
  applyAction(c, { type: 'scene/apply', scene: 'cripta' }, GM, rng);
  const initiative = (n: number) => (c.tokens[c.tokens.length - 1].initiative = n);
  for (const [characterId, x, y, n] of HEROES) {
    applyAction(c, { type: 'token/addCharacter', characterId, x, y }, GM, rng);
    initiative(n);
  }
  for (const [monsterId, x, y, n] of ENEMIES) {
    applyAction(c, { type: 'token/addMonster', monsterId, x, y }, GM, rng);
    initiative(n);
  }
  applyAction(c, { type: 'combat/start' }, GM, rng);
  c.journal = { text: INTRO, shared: true, updatedAt: c.createdAt };
  c.chat = [];
  applyAction(c, { type: 'chat/send', text: 'Es el turno de Farmo: elige un ataque o un conjuro en la barra y toca a un enemigo. Más pistas en Diario.' }, GM, rng);
  return c;
}
