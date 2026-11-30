// Descarga los íconos de game-icons.net (CC BY 3.0) usados por la interfaz y los deja en public/icons.
// Uso: node scripts/fetch-icons.mjs
import fs from 'node:fs/promises';
import path from 'node:path';

const ICONS = {
  // Monstruos del bestiario SRD (clave = id sin "srd-")
  kobold: 'delapouite/horned-reptile',
  bandido: 'delapouite/bandit',
  guardia: 'delapouite/guards',
  sectario: 'lorc/cultist',
  'rata-gigante': 'delapouite/rat',
  goblin: 'delapouite/goblin-head',
  esqueleto: 'skoll/skeleton',
  zombi: 'delapouite/shambling-zombie',
  lobo: 'lorc/wolf-head',
  orco: 'delapouite/orc-head',
  hobgoblin: 'caro-asercion/goblin',
  gnoll: 'caro-asercion/hyena-head',
  bugbear: 'delapouite/brute',
  'lobo-terrible': 'lorc/direwolf',
  'arana-gigante': 'carl-olsen/spider-face',
  necrofago: 'sbed/death-skull',
  'oso-pardo': 'delapouite/bear-head',
  'capitan-bandido': 'darkzaitzev/hooded-assassin',
  ogro: 'delapouite/ogre',
  mimico: 'delapouite/mimic-chest',
  'cubo-gelatinoso': 'cathelineau/transparent-slime',
  lechuzoso: 'caro-asercion/barn-owl',
  minotauro: 'lorc/minotaur',
  tumulario: 'lorc/horned-skull',
  trol: 'skoll/troll',
  'dragon-rojo-joven': 'lorc/dragon-head',
  // Clases
  'clase-barbaro': 'delapouite/barbarian',
  'clase-bardo': 'lorc/lyre',
  'clase-brujo': 'delapouite/warlock-eye',
  'clase-clerigo': 'lorc/holy-symbol',
  'clase-druida': 'delapouite/oak-leaf',
  'clase-explorador': 'delapouite/bow-arrow',
  'clase-guerrero': 'lorc/crossed-swords',
  'clase-hechicero': 'delapouite/dragon-orb',
  'clase-mago': 'lorc/pointy-hat',
  'clase-monje': 'lorc/fist',
  'clase-paladin': 'delapouite/black-knight-helm',
  'clase-picaro': 'lorc/cloak-dagger',
  // Genéricos
  pnj: 'lorc/cowled',
  objeto: 'delapouite/cargo-crate',
  monstruo: 'lorc/imp',
  // Dados
  d4: 'skoll/d4',
  d6: 'delapouite/dice-six-faces-six',
  d8: 'delapouite/dice-eight-faces-eight',
  d10: 'skoll/d10',
  d12: 'skoll/d12',
  d20: 'delapouite/dice-twenty-faces-twenty',
  d100: 'delapouite/perspective-dice-six-faces-random',
  // Interfaz
  mover: 'lorc/grab',
  regla: 'delapouite/measure-tape',
  senal: 'delapouite/position-marker',
  revelar: 'delapouite/striped-sun',
  niebla: 'delapouite/fog',
  brujula: 'lorc/compass',
  ajustes: 'lorc/cog',
  mapa: 'lorc/treasure-map',
  oculto: 'lorc/hidden',
  espadas: 'lorc/crossed-swords',
  diario: 'delapouite/scroll-quill',
  bestiario: 'lorc/evil-book',
  personajes: 'lorc/cowled',
  calavera: 'badges/skull',
  escudo: 'badges/shield',
  taberna: 'delapouite/tavern-sign',
  mazmorra: 'delapouite/dungeon-gate',
  castillo: 'delapouite/castle',
  atrezo: 'delapouite/wooden-chair',
  pincel: 'delapouite/paint-brush',
  goma: 'delapouite/paint-roller',
  // Atrezo (shared/props.ts)
  'prop-mesa': 'delapouite/table',
  'prop-mesa-redonda': 'delapouite/round-table',
  'prop-silla': 'delapouite/wooden-chair',
  'prop-taburete': 'delapouite/bar-stool',
  'prop-banco': 'delapouite/park-bench',
  'prop-barril': 'delapouite/barrel',
  'prop-cama': 'delapouite/bed',
  'prop-estanteria': 'delapouite/bookshelf',
  'prop-caldero': 'lorc/cauldron',
  'prop-yunque': 'lorc/anvil',
  'prop-vela': 'lorc/candle-holder',
  'prop-farol': 'lorc/lantern',
  'prop-cofre': 'delapouite/chest',
  'prop-caja': 'delapouite/wooden-crate',
  'prop-columna': 'delapouite/ionic-column',
  'prop-estatua': 'delapouite/colombian-statue',
  'prop-trono': 'lorc/stone-throne',
  'prop-altar': 'delapouite/star-altar',
  'prop-ataud': 'lorc/coffin',
  'prop-lapida': 'lorc/tombstone',
  'prop-huesos': 'lorc/crossed-bones',
  'prop-telarana': 'lorc/cobweb',
  'prop-puerta': 'delapouite/door',
  'prop-escaleras': 'delapouite/stairs',
  'prop-antorcha': 'delapouite/torch',
  'prop-muro': 'delapouite/stone-wall',
  'prop-arbol': 'delapouite/fruit-tree',
  'prop-pino': 'lorc/pine-tree',
  'prop-arbusto': 'delapouite/berry-bush',
  'prop-roca': 'lorc/rock',
  'prop-tronco': 'delapouite/log',
  'prop-hoguera': 'lorc/campfire',
  'prop-tienda': 'delapouite/camping-tent',
  'prop-carro': 'delapouite/old-wagon',
  'prop-pozo': 'delapouite/well',
  'prop-valla': 'lorc/wooden-fence',
  'prop-seta': 'lorc/mushroom',
  'prop-fuente': 'lorc/fountain',
  'prop-mesa-mantel': 'delapouite/table',
  'prop-tonel': 'delapouite/barrel',
  'prop-botella': 'delapouite/beer-bottle',
  'prop-cubo': 'delapouite/empty-wood-bucket',
  'prop-saco': 'lorc/swap-bag',
  'prop-baul': 'lorc/locked-chest',
  'prop-tesoro': 'delapouite/coins-pile',
  'prop-calavera-vela': 'lorc/candle-skull',
  'prop-estandarte': 'delapouite/vertical-banner',
  'prop-armas': 'delapouite/sword-altar',
  'prop-escombros': 'delapouite/stone-pile',
  'prop-barrera': 'delapouite/barricade',
  'prop-arco': 'delapouite/arch-bridge',
  'prop-cripta': 'delapouite/crypt-entrance',
  'prop-arbol-seco': 'caro-asercion/willow-tree',
  'prop-carretilla': 'delapouite/wheelbarrow',
  'prop-armero': 'lorc/crossed-swords',
  'prop-diana': 'lorc/archery-target',
  'prop-calabaza': 'lorc/pumpkin-lantern',
};

const out = path.resolve('public/icons');
await fs.mkdir(out, { recursive: true });
const credits = new Set();

for (const [key, src] of Object.entries(ICONS)) {
  const url = `https://raw.githubusercontent.com/game-icons/icons/master/${src}.svg`;
  const res = await fetch(url, { headers: { 'User-Agent': 'forjamesa-build' } });
  if (!res.ok) {
    console.error(`✗ ${key}: ${res.status} ${url}`);
    continue;
  }
  let svg = await res.text();
  // Quita el cuadrado negro de fondo y deja el glifo en negro (se usa como máscara CSS)
  svg = svg.replace(/<path d="M0 0h512v512H0z"\s*\/>/, '').replace(/fill="#fff"/g, 'fill="#000"');
  if (!/^<svg[\s\S]*<\/svg>\s*$/.test(svg.trim()) || /<script/i.test(svg)) {
    console.error(`✗ ${key}: contenido inesperado`);
    continue;
  }
  await fs.writeFile(path.join(out, `${key}.svg`), svg);
  credits.add(src.split('/')[0]);
  console.log(`✓ ${key}`);
}

await fs.writeFile(
  path.join(out, 'CREDITOS.txt'),
  `Íconos de https://game-icons.net bajo licencia CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/).\nAutores: ${[...credits].sort().join(', ')}.\nModificados: fondo eliminado para usarlos como máscara de color.\n`,
);
