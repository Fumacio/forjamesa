// Catálogo de atrezo (muebles y objetos de escenario) que el DM puede colocar en el mapa.
// `size` es el número de casillas por lado; el modelo 3D se construye en src/three/models.ts
// y el ícono 2D es public/icons/prop-<id>.svg.

export interface PropDef {
  id: string;
  name: string;
  category: 'Taberna' | 'Mazmorra' | 'Exterior';
  size: number;
}

export const PROPS: PropDef[] = [
  // Taberna y hogar
  { id: 'mesa', name: 'Mesa', category: 'Taberna', size: 2 },
  { id: 'mesa-redonda', name: 'Mesa redonda', category: 'Taberna', size: 1 },
  { id: 'silla', name: 'Silla', category: 'Taberna', size: 1 },
  { id: 'taburete', name: 'Taburete', category: 'Taberna', size: 1 },
  { id: 'banco', name: 'Banco', category: 'Taberna', size: 2 },
  { id: 'barril', name: 'Barril', category: 'Taberna', size: 1 },
  { id: 'cama', name: 'Cama', category: 'Taberna', size: 2 },
  { id: 'estanteria', name: 'Estantería', category: 'Taberna', size: 2 },
  { id: 'caldero', name: 'Caldero', category: 'Taberna', size: 1 },
  { id: 'yunque', name: 'Yunque', category: 'Taberna', size: 1 },
  { id: 'vela', name: 'Candelabro', category: 'Taberna', size: 1 },
  { id: 'farol', name: 'Farol', category: 'Taberna', size: 1 },
  // Mazmorra
  { id: 'cofre', name: 'Cofre', category: 'Mazmorra', size: 1 },
  { id: 'caja', name: 'Caja', category: 'Mazmorra', size: 1 },
  { id: 'columna', name: 'Columna', category: 'Mazmorra', size: 1 },
  { id: 'estatua', name: 'Estatua', category: 'Mazmorra', size: 1 },
  { id: 'trono', name: 'Trono', category: 'Mazmorra', size: 1 },
  { id: 'altar', name: 'Altar', category: 'Mazmorra', size: 2 },
  { id: 'ataud', name: 'Ataúd', category: 'Mazmorra', size: 2 },
  { id: 'lapida', name: 'Lápida', category: 'Mazmorra', size: 1 },
  { id: 'huesos', name: 'Huesos', category: 'Mazmorra', size: 1 },
  { id: 'telarana', name: 'Telaraña', category: 'Mazmorra', size: 1 },
  { id: 'puerta', name: 'Puerta', category: 'Mazmorra', size: 1 },
  { id: 'escaleras', name: 'Escaleras', category: 'Mazmorra', size: 2 },
  { id: 'antorcha', name: 'Antorcha', category: 'Mazmorra', size: 1 },
  { id: 'muro', name: 'Muro', category: 'Mazmorra', size: 1 },
  // Exterior
  { id: 'arbol', name: 'Árbol', category: 'Exterior', size: 2 },
  { id: 'pino', name: 'Pino', category: 'Exterior', size: 2 },
  { id: 'arbusto', name: 'Arbusto', category: 'Exterior', size: 1 },
  { id: 'roca', name: 'Roca', category: 'Exterior', size: 1 },
  { id: 'tronco', name: 'Tronco', category: 'Exterior', size: 2 },
  { id: 'hoguera', name: 'Hoguera', category: 'Exterior', size: 1 },
  { id: 'tienda', name: 'Tienda', category: 'Exterior', size: 2 },
  { id: 'carro', name: 'Carro', category: 'Exterior', size: 2 },
  { id: 'pozo', name: 'Pozo', category: 'Exterior', size: 1 },
  { id: 'valla', name: 'Valla', category: 'Exterior', size: 1 },
  { id: 'seta', name: 'Setas', category: 'Exterior', size: 1 },
  { id: 'fuente', name: 'Fuente', category: 'Exterior', size: 2 },
];

export const PROP_BY_ID = new Map(PROPS.map((p) => [p.id, p]));
