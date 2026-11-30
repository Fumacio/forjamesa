// Terrenos (texturas CC0 de Poly Haven en public/textures) y escenas preajustadas
// (terreno + atrezo ya colocado) para el editor de mapas.

export type TerrainCategory = 'Interiores' | 'Mazmorras' | 'Naturaleza' | 'Agua y frío';

export interface TerrainDef {
  id: string;
  name: string;
  category: TerrainCategory;
  tile: number; // casillas por repetición de la textura
}

export const TERRAINS: TerrainDef[] = [
  { id: 'taberna', name: 'Suelo de madera', category: 'Interiores', tile: 3 },
  { id: 'tablones', name: 'Tablones oscuros', category: 'Interiores', tile: 3 },
  { id: 'ladrillo', name: 'Suelo de ladrillo', category: 'Interiores', tile: 3 },
  { id: 'templo', name: 'Mármol de templo', category: 'Interiores', tile: 4 },
  { id: 'mazmorra', name: 'Adoquines', category: 'Mazmorras', tile: 4 },
  { id: 'castillo', name: 'Losas de castillo', category: 'Mazmorras', tile: 4 },
  { id: 'musgo', name: 'Adoquín con musgo', category: 'Mazmorras', tile: 4 },
  { id: 'cueva', name: 'Roca de cueva', category: 'Mazmorras', tile: 6 },
  { id: 'tierra', name: 'Tierra batida', category: 'Mazmorras', tile: 4 },
  { id: 'pradera', name: 'Pradera', category: 'Naturaleza', tile: 5 },
  { id: 'bosque', name: 'Suelo de bosque', category: 'Naturaleza', tile: 5 },
  { id: 'hojas', name: 'Hojarasca', category: 'Naturaleza', tile: 4 },
  { id: 'camino', name: 'Camino de hierba', category: 'Naturaleza', tile: 6 },
  { id: 'pantano', name: 'Pantano', category: 'Agua y frío', tile: 5 },
  { id: 'playa', name: 'Costa', category: 'Agua y frío', tile: 5 },
  { id: 'nieve', name: 'Tundra nevada', category: 'Agua y frío', tile: 5 },
];

export const terrainUrl = (id: string) => `/textures/${id}.jpg`;

// ---------- Escenas preajustadas ----------

/** [id de atrezo, x, y, giro en cuartos de vuelta] */
type Placed = [string, number, number, number?];

export interface SceneDef {
  id: string;
  name: string;
  description: string;
  terrain: string;
  cols: number;
  rows: number;
  props: Placed[];
}

const row = (prop: string, xs: number[], y: number, rot = 0): Placed[] => xs.map((x) => [prop, x, y, rot]);
const col = (prop: string, x: number, ys: number[], rot = 0): Placed[] => ys.map((y) => [prop, x, y, rot]);

export const SCENES: SceneDef[] = [
  {
    id: 'taberna',
    name: 'Taberna',
    description: 'Mesas largas, barra con toneles y dormitorio al fondo.',
    terrain: 'taberna',
    cols: 18,
    rows: 14,
    props: [
      ['mesa', 3, 3, 0], ...col('silla', 2, [3, 4], 1), ...col('silla', 5, [3, 4], 3),
      ['mesa-mantel', 8, 3, 0], ...col('silla', 7, [3, 4], 1), ...col('silla', 10, [3, 4], 3),
      ['mesa-redonda', 4, 8], ['taburete', 3, 8], ['taburete', 5, 8], ['mesa-redonda', 8, 8], ['taburete', 7, 8], ['taburete', 9, 8],
      ['tonel', 13, 1, 1], ['barril', 15, 1], ['barril', 16, 1], ...col('barril', 16, [2, 3]),
      ['estanteria', 13, 5, 3], ['vela', 4, 6], ['vela', 9, 6], ['farol', 1, 12], ['farol', 16, 12],
      ['cama', 13, 9, 0], ['cama', 15, 9, 0], ['baul', 12, 12], ['botella', 6, 3], ['caja', 1, 1],
    ],
  },
  {
    id: 'cripta',
    name: 'Cripta',
    description: 'Ataúdes entre columnas, altar con velas y estandartes.',
    terrain: 'musgo',
    cols: 16,
    rows: 14,
    props: [
      ...col('columna', 3, [2, 5, 8, 11]), ...col('columna', 12, [2, 5, 8, 11]),
      ['ataud', 5, 3], ['ataud', 9, 3], ['ataud', 5, 8], ['ataud', 9, 8],
      ['altar', 7, 0], ['calavera-vela', 6, 1], ['calavera-vela', 9, 1], ['estandarte', 2, 0], ['estandarte', 13, 0],
      ['huesos', 1, 7], ['huesos', 14, 10], ['escombros', 13, 12], ['antorcha', 1, 13], ['antorcha', 14, 13],
    ],
  },
  {
    id: 'trono',
    name: 'Sala del trono',
    description: 'Pasillo de columnas hasta el trono, con tesoro y guardia.',
    terrain: 'templo',
    cols: 16,
    rows: 16,
    props: [
      ['trono', 7, 1], ['estandarte', 6, 0], ['estandarte', 9, 0], ['tesoro', 5, 2], ['cofre', 10, 2],
      ...col('columna', 4, [4, 7, 10, 13]), ...col('columna', 11, [4, 7, 10, 13]),
      ...col('antorcha', 2, [5, 9, 13]), ...col('antorcha', 13, [5, 9, 13]), ['estatua', 1, 1], ['estatua', 14, 1], ['armas', 7, 14],
    ],
  },
  {
    id: 'campamento',
    name: 'Campamento bandido',
    description: 'Tiendas alrededor de una hoguera, armero y botín.',
    terrain: 'bosque',
    cols: 20,
    rows: 16,
    props: [
      ['hoguera', 9, 7], ['tronco', 7, 9], ['tronco', 10, 4],
      ['tienda', 3, 3], ['tienda', 14, 3], ['tienda', 4, 11],
      ['armero', 13, 9], ['diana', 16, 10], ['caja', 15, 12], ['saco', 16, 13], ['barril', 14, 13], ['cofre', 8, 12],
      ['arbol', 0, 0], ['pino', 18, 0], ['arbol', 18, 14], ['pino', 0, 14], ['roca', 11, 14], ['arbusto', 1, 8], ['arbusto', 18, 7],
    ],
  },
  {
    id: 'claro',
    name: 'Claro del bosque',
    description: 'Un claro rodeado de árboles, rocas y setas.',
    terrain: 'pradera',
    cols: 20,
    rows: 16,
    props: [
      ['arbol', 1, 1], ['pino', 5, 0], ['arbol', 12, 1], ['pino', 17, 2], ['arbol', 0, 7], ['pino', 18, 8], ['arbol', 2, 13], ['pino', 9, 14], ['arbol', 16, 13],
      ['roca', 8, 5], ['roca', 13, 9], ['roca', 6, 11], ['tronco', 10, 7, 1], ['seta', 4, 6], ['seta', 15, 6], ['arbusto', 11, 3], ['arbusto', 3, 10], ['arbusto', 14, 12],
    ],
  },
  {
    id: 'cementerio',
    name: 'Cementerio',
    description: 'Tumbas, árboles secos y una cripta tras la valla.',
    terrain: 'hojas',
    cols: 20,
    rows: 16,
    props: [
      ['cripta', 8, 0],
      ...row('valla', [0, 2, 4, 6], 5), ...row('valla', [12, 14, 16, 18], 5),
      ...row('lapida', [2, 5, 8, 11, 14, 17], 8), ...row('lapida', [3, 6, 9, 12, 15], 11),
      ['arbol-seco', 0, 0], ['arbol-seco', 17, 0], ['arbol-seco', 1, 13], ['calabaza', 18, 13], ['farol', 7, 6], ['farol', 12, 6], ['huesos', 10, 14],
    ],
  },
  {
    id: 'cueva',
    name: 'Cueva del tesoro',
    description: 'Rocas, escombros y un tesoro custodiado.',
    terrain: 'cueva',
    cols: 18,
    rows: 14,
    props: [
      ['roca', 1, 1], ['roca', 2, 2], ['roca', 15, 1], ['roca', 16, 3], ['roca', 1, 11], ['roca', 16, 12], ['roca', 6, 6],
      ['escombros', 3, 5], ['escombros', 12, 9], ['tesoro', 13, 2], ['tesoro', 14, 4], ['cofre', 12, 3], ['huesos', 8, 10], ['calavera-vela', 11, 2], ['antorcha', 9, 0],
    ],
  },
  {
    id: 'emboscada',
    name: 'Camino de emboscada',
    description: 'Un carro volcado en el camino, entre árboles y rocas.',
    terrain: 'camino',
    cols: 22,
    rows: 14,
    props: [
      ['carro', 9, 6, 1], ['barrera', 14, 6, 1], ['caja', 12, 9], ['saco', 11, 4], ['barril', 7, 8],
      ['arbol', 1, 1], ['pino', 5, 0], ['arbol', 17, 0], ['pino', 20, 3], ['arbol', 2, 11], ['pino', 18, 11],
      ['roca', 6, 3], ['roca', 15, 11], ['arbusto', 4, 7], ['arbusto', 19, 7], ['tronco', 12, 1],
    ],
  },
];

export const SCENE_BY_ID = new Map(SCENES.map((s) => [s.id, s]));
