// Bestiario básico basado en el System Reference Document 5.1 (CC BY 4.0, Wizards of the Coast).
import type { Abilities, Monster } from './types.ts';

const ab = (str: number, dex: number, con: number, int: number, wis: number, cha: number): Abilities => ({ str, dex, con, int, wis, cha });

type M = Omit<Monster, 'id'>;

const LIST: M[] = [
  {
    name: 'Kóbold', size: 'Pequeño', type: 'Humanoide', ac: 12, hp: 5, hpFormula: '2d6-2', speed: '9 m',
    abilities: ab(7, 15, 9, 8, 7, 8), cr: '1/8', xp: 25,
    traits: 'Tácticas de manada: ventaja si un aliado está a 1,5 m del objetivo. Sensibilidad a la luz solar.',
    actions: [
      { name: 'Daga', text: 'Cuerpo a cuerpo, alcance 1,5 m.', toHit: 4, damage: '1d4+2' },
      { name: 'Honda', text: 'A distancia 9/36 m.', toHit: 4, damage: '1d4+2' },
    ],
  },
  {
    name: 'Bandido', size: 'Mediano', type: 'Humanoide', ac: 12, hp: 11, hpFormula: '2d8+2', speed: '9 m',
    abilities: ab(11, 12, 12, 10, 10, 10), cr: '1/8', xp: 25, traits: '',
    actions: [
      { name: 'Cimitarra', text: 'Cuerpo a cuerpo, 1,5 m. Daño cortante.', toHit: 3, damage: '1d6+1' },
      { name: 'Ballesta ligera', text: 'A distancia 24/96 m. Daño perforante.', toHit: 3, damage: '1d8+1' },
    ],
  },
  {
    name: 'Guardia', size: 'Mediano', type: 'Humanoide', ac: 16, hp: 11, hpFormula: '2d8+2', speed: '9 m',
    abilities: ab(13, 12, 12, 10, 11, 10), cr: '1/8', xp: 25, traits: '',
    actions: [{ name: 'Lanza', text: 'Cuerpo a cuerpo o arrojadiza 6/18 m.', toHit: 3, damage: '1d6+1' }],
  },
  {
    name: 'Sectario', size: 'Mediano', type: 'Humanoide', ac: 12, hp: 9, hpFormula: '2d8', speed: '9 m',
    abilities: ab(11, 12, 10, 10, 11, 10), cr: '1/8', xp: 25,
    traits: 'Devoción oscura: ventaja en salvaciones contra ser hechizado o asustado.',
    actions: [{ name: 'Cimitarra', text: 'Cuerpo a cuerpo, 1,5 m.', toHit: 3, damage: '1d6+1' }],
  },
  {
    name: 'Rata gigante', size: 'Pequeño', type: 'Bestia', ac: 12, hp: 7, hpFormula: '2d6', speed: '9 m',
    abilities: ab(7, 15, 11, 2, 10, 4), cr: '1/8', xp: 25, traits: 'Tácticas de manada. Visión en la oscuridad 18 m.',
    actions: [{ name: 'Mordisco', text: 'Cuerpo a cuerpo, 1,5 m.', toHit: 4, damage: '1d4+2' }],
  },
  {
    name: 'Goblin', size: 'Pequeño', type: 'Humanoide', ac: 15, hp: 7, hpFormula: '2d6', speed: '9 m',
    abilities: ab(8, 14, 10, 10, 8, 8), cr: '1/4', xp: 50,
    traits: 'Huida ágil: puede Destrabarse u Ocultarse como acción adicional.',
    actions: [
      { name: 'Cimitarra', text: 'Cuerpo a cuerpo, 1,5 m.', toHit: 4, damage: '1d6+2' },
      { name: 'Arco corto', text: 'A distancia 24/96 m.', toHit: 4, damage: '1d6+2' },
    ],
  },
  {
    name: 'Esqueleto', size: 'Mediano', type: 'No muerto', ac: 13, hp: 13, hpFormula: '2d8+4', speed: '9 m',
    abilities: ab(10, 14, 15, 6, 8, 5), cr: '1/4', xp: 50,
    traits: 'Vulnerable a contundente. Inmune a veneno. No puede ser envenenado ni agotado.',
    actions: [
      { name: 'Espada corta', text: 'Cuerpo a cuerpo, 1,5 m.', toHit: 4, damage: '1d6+2' },
      { name: 'Arco corto', text: 'A distancia 24/96 m.', toHit: 4, damage: '1d6+2' },
    ],
  },
  {
    name: 'Zombi', size: 'Mediano', type: 'No muerto', ac: 8, hp: 22, hpFormula: '3d8+9', speed: '6 m',
    abilities: ab(13, 6, 16, 3, 6, 5), cr: '1/4', xp: 50,
    traits: 'Fortaleza de no muerto: si cae a 0 PG, salvación de CON (CD 5 + daño) para quedar a 1 PG, salvo daño radiante o crítico.',
    actions: [{ name: 'Golpe', text: 'Cuerpo a cuerpo, 1,5 m.', toHit: 3, damage: '1d6+1' }],
  },
  {
    name: 'Lobo', size: 'Mediano', type: 'Bestia', ac: 13, hp: 11, hpFormula: '2d8+2', speed: '12 m',
    abilities: ab(12, 15, 12, 3, 12, 6), cr: '1/4', xp: 50, traits: 'Olfato y oído agudos. Tácticas de manada.',
    actions: [{ name: 'Mordisco', text: 'Si impacta, salvación de FUE CD 11 o queda derribado.', toHit: 4, damage: '2d4+2' }],
  },
  {
    name: 'Orco', size: 'Mediano', type: 'Humanoide', ac: 13, hp: 15, hpFormula: '2d8+6', speed: '9 m',
    abilities: ab(16, 12, 16, 7, 11, 10), cr: '1/2', xp: 100,
    traits: 'Agresivo: como acción adicional se mueve hasta su velocidad hacia un enemigo visible.',
    actions: [
      { name: 'Gran hacha', text: 'Cuerpo a cuerpo, 1,5 m.', toHit: 5, damage: '1d12+3' },
      { name: 'Jabalina', text: 'Cuerpo a cuerpo o arrojadiza 9/36 m.', toHit: 5, damage: '1d6+3' },
    ],
  },
  {
    name: 'Hobgoblin', size: 'Mediano', type: 'Humanoide', ac: 18, hp: 11, hpFormula: '2d8+2', speed: '9 m',
    abilities: ab(13, 12, 12, 10, 10, 9), cr: '1/2', xp: 100,
    traits: 'Ventaja marcial: una vez por turno +2d6 de daño si un aliado está a 1,5 m del objetivo.',
    actions: [
      { name: 'Espada larga', text: 'Cuerpo a cuerpo, 1,5 m.', toHit: 3, damage: '1d8+1' },
      { name: 'Arco largo', text: 'A distancia 45/180 m.', toHit: 3, damage: '1d8+1' },
    ],
  },
  {
    name: 'Gnoll', size: 'Mediano', type: 'Humanoide', ac: 15, hp: 22, hpFormula: '5d8', speed: '9 m',
    abilities: ab(14, 12, 11, 6, 10, 7), cr: '1/2', xp: 100,
    traits: 'Desenfreno: al dejar a una criatura a 0 PG, puede moverse y morder como acción adicional.',
    actions: [
      { name: 'Mordisco', text: 'Cuerpo a cuerpo, 1,5 m.', toHit: 4, damage: '1d4+2' },
      { name: 'Lanza', text: 'Cuerpo a cuerpo o arrojadiza.', toHit: 4, damage: '1d6+2' },
      { name: 'Arco largo', text: 'A distancia 45/180 m.', toHit: 3, damage: '1d8+1' },
    ],
  },
  {
    name: 'Bugbear', size: 'Mediano', type: 'Humanoide', ac: 16, hp: 27, hpFormula: '5d8+5', speed: '9 m',
    abilities: ab(15, 14, 13, 8, 11, 9), cr: '1', xp: 200,
    traits: 'Bruto: +1 dado de daño cuerpo a cuerpo. Ataque sorpresa: +2d6 contra criaturas sorprendidas.',
    actions: [
      { name: 'Lucero del alba', text: 'Cuerpo a cuerpo, 1,5 m.', toHit: 4, damage: '2d8+2' },
      { name: 'Jabalina', text: 'Cuerpo a cuerpo (2d6+2) o arrojadiza (1d6+2).', toHit: 4, damage: '2d6+2' },
    ],
  },
  {
    name: 'Lobo terrible', size: 'Grande', type: 'Bestia', ac: 14, hp: 37, hpFormula: '5d10+10', speed: '15 m',
    abilities: ab(17, 15, 15, 3, 12, 7), cr: '1', xp: 200, traits: 'Olfato y oído agudos. Tácticas de manada.',
    actions: [{ name: 'Mordisco', text: 'Si impacta, salvación de FUE CD 13 o queda derribado.', toHit: 5, damage: '2d6+3' }],
  },
  {
    name: 'Araña gigante', size: 'Grande', type: 'Bestia', ac: 14, hp: 26, hpFormula: '4d10+4', speed: '9 m, trepar 9 m',
    abilities: ab(14, 16, 12, 2, 11, 4), cr: '1', xp: 200, traits: 'Trepar como arácnido. Sentido de la telaraña. Caminar por telarañas.',
    actions: [
      { name: 'Mordisco', text: '+2d8 veneno (salvación de CON CD 11, mitad).', toHit: 5, damage: '1d8+3' },
      { name: 'Telaraña (5–6)', text: 'A distancia 9/18 m. El objetivo queda apresado (CD 12 FUE para escapar).', toHit: 5 },
    ],
  },
  {
    name: 'Necrófago', size: 'Mediano', type: 'No muerto', ac: 12, hp: 22, hpFormula: '5d8', speed: '9 m',
    abilities: ab(13, 15, 10, 7, 10, 6), cr: '1', xp: 200, traits: 'Inmune a veneno, hechizo y agotamiento.',
    actions: [
      { name: 'Mordisco', text: 'Cuerpo a cuerpo, 1,5 m.', toHit: 2, damage: '2d6+2' },
      { name: 'Garras', text: 'Salvación de CON CD 10 o paralizado 1 minuto (no elfos ni no muertos).', toHit: 4, damage: '2d4+2' },
    ],
  },
  {
    name: 'Oso pardo', size: 'Grande', type: 'Bestia', ac: 11, hp: 34, hpFormula: '4d10+12', speed: '12 m, trepar 9 m',
    abilities: ab(19, 10, 16, 2, 13, 7), cr: '1', xp: 200, traits: 'Olfato agudo. Multiataque: mordisco y garras.',
    actions: [
      { name: 'Mordisco', text: 'Cuerpo a cuerpo, 1,5 m.', toHit: 6, damage: '1d8+4' },
      { name: 'Garras', text: 'Cuerpo a cuerpo, 1,5 m.', toHit: 6, damage: '2d6+4' },
    ],
  },
  {
    name: 'Capitán bandido', size: 'Mediano', type: 'Humanoide', ac: 15, hp: 65, hpFormula: '10d8+20', speed: '9 m',
    abilities: ab(15, 16, 14, 14, 11, 14), cr: '2', xp: 450,
    traits: 'Multiataque: dos cimitarras y una daga. Parada: reacción, +2 CA contra un ataque cuerpo a cuerpo.',
    actions: [
      { name: 'Cimitarra', text: 'Cuerpo a cuerpo, 1,5 m.', toHit: 5, damage: '1d6+3' },
      { name: 'Daga', text: 'Cuerpo a cuerpo o arrojadiza 6/18 m.', toHit: 5, damage: '1d4+3' },
    ],
  },
  {
    name: 'Ogro', size: 'Grande', type: 'Gigante', ac: 11, hp: 59, hpFormula: '7d10+21', speed: '12 m',
    abilities: ab(19, 8, 16, 5, 7, 7), cr: '2', xp: 450, traits: '',
    actions: [
      { name: 'Gran clava', text: 'Cuerpo a cuerpo, 1,5 m.', toHit: 6, damage: '2d8+4' },
      { name: 'Jabalina', text: 'Cuerpo a cuerpo o arrojadiza 9/36 m.', toHit: 6, damage: '2d6+4' },
    ],
  },
  {
    name: 'Mímico', size: 'Mediano', type: 'Monstruosidad', ac: 12, hp: 58, hpFormula: '9d8+18', speed: '4,5 m',
    abilities: ab(17, 12, 15, 5, 13, 8), cr: '2', xp: 450,
    traits: 'Cambiaformas. Adhesivo: lo que toca queda pegado. Apariencia falsa de objeto.',
    actions: [
      { name: 'Seudópodo', text: 'El objetivo queda adherido (CD 13 para escapar).', toHit: 5, damage: '1d8+3' },
      { name: 'Mordisco', text: '+1d8 ácido.', toHit: 5, damage: '1d8+3' },
    ],
  },
  {
    name: 'Cubo gelatinoso', size: 'Grande', type: 'Cieno', ac: 6, hp: 84, hpFormula: '8d10+40', speed: '4,5 m',
    abilities: ab(14, 3, 20, 1, 6, 1), cr: '2', xp: 450,
    traits: 'Cuerpo de cieno: puede ocupar el espacio de otros. Transparente. Engullir (salvación DES CD 12).',
    actions: [{ name: 'Seudópodo', text: 'Daño de ácido.', toHit: 4, damage: '3d6' }],
  },
  {
    name: 'Lechuzoso', size: 'Grande', type: 'Monstruosidad', ac: 13, hp: 59, hpFormula: '7d10+21', speed: '12 m',
    abilities: ab(20, 12, 17, 3, 12, 7), cr: '3', xp: 700, traits: 'Vista y olfato agudos. Multiataque: pico y garras.',
    actions: [
      { name: 'Pico', text: 'Cuerpo a cuerpo, 1,5 m.', toHit: 7, damage: '1d10+5' },
      { name: 'Garras', text: 'Cuerpo a cuerpo, 1,5 m.', toHit: 7, damage: '2d8+5' },
    ],
  },
  {
    name: 'Minotauro', size: 'Grande', type: 'Monstruosidad', ac: 14, hp: 76, hpFormula: '9d10+27', speed: '12 m',
    abilities: ab(18, 11, 16, 6, 16, 9), cr: '3', xp: 700,
    traits: 'Carga: tras moverse 3 m en línea recta, la cornada hace +2d8 y puede empujar 3 m.',
    actions: [
      { name: 'Gran hacha', text: 'Cuerpo a cuerpo, 1,5 m.', toHit: 6, damage: '2d12+4' },
      { name: 'Cornada', text: 'Cuerpo a cuerpo, 1,5 m.', toHit: 6, damage: '2d8+4' },
    ],
  },
  {
    name: 'Tumulario', size: 'Mediano', type: 'No muerto', ac: 14, hp: 45, hpFormula: '6d8+18', speed: '9 m',
    abilities: ab(15, 14, 16, 10, 13, 15), cr: '3', xp: 700,
    traits: 'Multiataque: dos espadas largas o dos arcos; puede sustituir uno por drenar vida. Sensibilidad a la luz solar.',
    actions: [
      { name: 'Drenar vida', text: 'Daño necrótico; reduce los PG máximos (salvación CON CD 13).', toHit: 4, damage: '1d6+2' },
      { name: 'Espada larga', text: 'Cuerpo a cuerpo, 1,5 m.', toHit: 4, damage: '1d8+2' },
      { name: 'Arco largo', text: 'A distancia 45/180 m.', toHit: 4, damage: '1d8+2' },
    ],
  },
  {
    name: 'Trol', size: 'Grande', type: 'Gigante', ac: 15, hp: 84, hpFormula: '8d10+40', speed: '9 m',
    abilities: ab(18, 13, 20, 7, 9, 7), cr: '5', xp: 1800,
    traits: 'Regeneración 10 al inicio de su turno salvo que reciba ácido o fuego. Multiataque: mordisco y dos garras.',
    actions: [
      { name: 'Mordisco', text: 'Cuerpo a cuerpo, 1,5 m.', toHit: 7, damage: '1d6+4' },
      { name: 'Garra', text: 'Cuerpo a cuerpo, 1,5 m.', toHit: 7, damage: '2d6+4' },
    ],
  },
  {
    name: 'Dragón rojo joven', size: 'Grande', type: 'Dragón', ac: 18, hp: 178, hpFormula: '17d10+85', speed: '12 m, trepar 12 m, volar 24 m',
    abilities: ab(23, 10, 21, 14, 11, 19), cr: '10', xp: 5900,
    traits: 'Inmune al fuego. Multiataque: mordisco y dos garras.',
    actions: [
      { name: 'Mordisco', text: '+1d6 fuego. Alcance 3 m.', toHit: 10, damage: '2d10+6' },
      { name: 'Garra', text: 'Cuerpo a cuerpo, 1,5 m.', toHit: 10, damage: '2d6+6' },
      { name: 'Aliento de fuego (5–6)', text: 'Cono de 9 m, salvación DES CD 17, mitad si supera.', damage: '16d6' },
    ],
  },
];

const slug = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

export const SRD_MONSTERS: Monster[] = LIST.map((m) => ({ ...m, id: `srd-${slug(m.name)}` }));

const byId = new Map(SRD_MONSTERS.map((m) => [m.id, m]));

/** Suma el resto del SRD (`srdMore.json`). Va aparte para que la página de inicio no lo descargue. */
export function addSrd(list: M[]) {
  for (const m of list) {
    const full = { ...m, id: `srd-${slug(m.name)}` };
    if (byId.has(full.id)) continue;
    byId.set(full.id, full);
    SRD_MONSTERS.push(full);
  }
}

/** Monstruo del bestiario o creado en la campaña. */
export const findMonster = (custom: Monster[], id: string | null | undefined) => (id ? (byId.get(id) ?? custom.find((m) => m.id === id)) : undefined);

/** Otros nombres con los que se conoce a una criatura, para el buscador. */
export const MONSTER_ALIAS: Record<string, string> = {
  'srd-necrofago': 'gul ghoul', 'srd-lechuzoso': 'oso lechuza owlbear', 'srd-mimico': 'mimeto mimic', 'srd-bugbear': 'osgo', 'srd-goblin': 'trasgo',
  'srd-trol': 'troll', 'srd-guiverno': 'wyvern', 'srd-cocatriz': 'cockatrice', 'srd-dragon-de-oropel-adulto': 'laton', 'srd-dragon-de-oropel-joven': 'laton',
  'srd-dragon-de-oropel-anciano': 'laton', 'srd-cria-de-dragon-de-oropel': 'laton', 'srd-monstruo-corrosivo': 'oxidador rust monster', 'srd-perro-intermitente': 'blink dog',
  'srd-cieno-gris': 'limo ooze', 'srd-pudin-negro': 'black pudding', 'srd-aparicion': 'wraith', 'srd-espectro': 'specter', 'srd-fantasma': 'ghost', 'srd-huargo': 'worg',
};

export const crValue = (cr: string) => (cr.includes('/') ? Number(cr.split('/')[0]) / Number(cr.split('/')[1]) : Number(cr));
