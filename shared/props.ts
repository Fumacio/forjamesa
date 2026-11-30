// Catálogo de atrezo (muebles y objetos de escenario) que el DM puede colocar en el mapa.
// - `size`: casillas por lado de su huella.
// - `model`: modelo glTF de los packs KayKit (CC0) en public/models/<pack>/; `fit` es el ancho
//   máximo en casillas que debe ocupar (a su tamaño por defecto). Sin `model` se usa el
//   modelo procedural de src/three/models.ts.
// - El ícono 2D es public/icons/prop-<id>.svg.

export interface PropDef {
  id: string;
  name: string;
  category: 'Taberna' | 'Mazmorra' | 'Exterior';
  size: number;
  model?: string;
  fit?: number;
}

export const PROPS: PropDef[] = [
  // Taberna y hogar
  { id: 'mesa', name: 'Mesa larga', category: 'Taberna', size: 2, model: 'dungeon/table_long_decorated_A.glb', fit: 1.9 },
  { id: 'mesa-mantel', name: 'Mesa con mantel', category: 'Taberna', size: 2, model: 'dungeon/table_long_tablecloth_decorated_A.glb', fit: 1.9 },
  { id: 'mesa-redonda', name: 'Mesa pequeña', category: 'Taberna', size: 1, model: 'dungeon/table_small_decorated_A.glb', fit: 0.95 },
  { id: 'silla', name: 'Silla', category: 'Taberna', size: 1, model: 'dungeon/chair.glb', fit: 0.45 },
  { id: 'taburete', name: 'Taburete', category: 'Taberna', size: 1, model: 'dungeon/stool.glb', fit: 0.4 },
  { id: 'banco', name: 'Banco', category: 'Taberna', size: 1, model: 'halloween/bench.gltf', fit: 1 },
  { id: 'barril', name: 'Barril', category: 'Taberna', size: 1, model: 'dungeon/barrel_large.glb', fit: 0.8 },
  { id: 'tonel', name: 'Tonel', category: 'Taberna', size: 2, model: 'dungeon/keg_decorated.glb', fit: 1.6 },
  { id: 'cama', name: 'Cama', category: 'Taberna', size: 2, model: 'dungeon/bed_decorated.glb', fit: 1.8 },
  { id: 'estanteria', name: 'Estantería', category: 'Taberna', size: 2, model: 'dungeon/shelves.glb', fit: 1.8 },
  { id: 'botella', name: 'Botella', category: 'Taberna', size: 1, model: 'dungeon/bottle_A_labeled_brown.glb', fit: 0.2 },
  { id: 'vela', name: 'Velas', category: 'Taberna', size: 1, model: 'dungeon/candle_triple.glb', fit: 0.4 },
  { id: 'farol', name: 'Farol', category: 'Taberna', size: 1, model: 'halloween/lantern_standing.gltf', fit: 0.45 },
  { id: 'caldero', name: 'Caldero', category: 'Taberna', size: 1 },
  { id: 'yunque', name: 'Yunque', category: 'Taberna', size: 1 },
  { id: 'cubo', name: 'Cubo de agua', category: 'Taberna', size: 1, model: 'hexagon/bucket_water.gltf', fit: 0.4 },
  { id: 'saco', name: 'Saco', category: 'Taberna', size: 1, model: 'hexagon/sack.gltf', fit: 0.5 },
  // Mazmorra
  { id: 'cofre', name: 'Cofre', category: 'Mazmorra', size: 1, model: 'dungeon/chest_gold.glb', fit: 0.8 },
  { id: 'baul', name: 'Baúl', category: 'Mazmorra', size: 1, model: 'dungeon/trunk_large_A.glb', fit: 0.8 },
  { id: 'tesoro', name: 'Montón de oro', category: 'Mazmorra', size: 1, model: 'dungeon/coin_stack_large.glb', fit: 0.75 },
  { id: 'caja', name: 'Cajas', category: 'Mazmorra', size: 1, model: 'dungeon/crates_stacked.glb', fit: 0.95 },
  { id: 'columna', name: 'Columna', category: 'Mazmorra', size: 1, model: 'dungeon/pillar_decorated.glb', fit: 1 },
  { id: 'estatua', name: 'Estatua', category: 'Mazmorra', size: 1 },
  { id: 'trono', name: 'Trono', category: 'Mazmorra', size: 1 },
  { id: 'altar', name: 'Altar', category: 'Mazmorra', size: 1, model: 'halloween/shrine_candles.gltf', fit: 0.9 },
  { id: 'ataud', name: 'Ataúd', category: 'Mazmorra', size: 2, model: 'halloween/coffin_decorated.gltf', fit: 1.5 },
  { id: 'lapida', name: 'Lápida', category: 'Mazmorra', size: 1, model: 'halloween/gravestone.gltf', fit: 0.8 },
  { id: 'huesos', name: 'Costillar', category: 'Mazmorra', size: 1, model: 'halloween/ribcage.gltf', fit: 0.6 },
  { id: 'calavera-vela', name: 'Calavera con vela', category: 'Mazmorra', size: 1, model: 'halloween/skull_candle.gltf', fit: 0.5 },
  { id: 'telarana', name: 'Telaraña', category: 'Mazmorra', size: 1 },
  { id: 'puerta', name: 'Muro con puerta', category: 'Mazmorra', size: 2, model: 'dungeon/wall_doorway.glb', fit: 2 },
  { id: 'muro', name: 'Muro', category: 'Mazmorra', size: 2, model: 'dungeon/wall.glb', fit: 2 },
  { id: 'escaleras', name: 'Escaleras', category: 'Mazmorra', size: 2, model: 'dungeon/stairs.glb', fit: 2 },
  { id: 'antorcha', name: 'Antorcha', category: 'Mazmorra', size: 1, model: 'dungeon/torch_lit.glb', fit: 0.35 },
  { id: 'estandarte', name: 'Estandarte', category: 'Mazmorra', size: 1, model: 'dungeon/banner_patternA_red.glb', fit: 0.8 },
  { id: 'armas', name: 'Espada y escudo', category: 'Mazmorra', size: 1, model: 'dungeon/sword_shield.glb', fit: 0.9 },
  { id: 'escombros', name: 'Escombros', category: 'Mazmorra', size: 2, model: 'dungeon/rubble_large.glb', fit: 1.9 },
  { id: 'barrera', name: 'Barrera', category: 'Mazmorra', size: 2, model: 'dungeon/barrier.glb', fit: 1.95 },
  { id: 'arco', name: 'Arco de piedra', category: 'Mazmorra', size: 2, model: 'halloween/arch.gltf', fit: 1.95 },
  { id: 'cripta', name: 'Cripta', category: 'Mazmorra', size: 4, model: 'halloween/crypt.gltf', fit: 3.6 },
  // Exterior
  { id: 'arbol', name: 'Árbol', category: 'Exterior', size: 2, model: 'hexagon/tree_single_B.gltf', fit: 1.9 },
  { id: 'pino', name: 'Árbol alto', category: 'Exterior', size: 2, model: 'hexagon/tree_single_A.gltf', fit: 1.7 },
  { id: 'arbol-seco', name: 'Árbol seco', category: 'Exterior', size: 2, model: 'halloween/tree_dead_large.gltf', fit: 1.5 },
  { id: 'arbusto', name: 'Arbusto', category: 'Exterior', size: 1 },
  { id: 'roca', name: 'Roca', category: 'Exterior', size: 1, model: 'hexagon/rock_single_A.gltf', fit: 0.95 },
  { id: 'tronco', name: 'Troncos', category: 'Exterior', size: 2, model: 'hexagon/resource_lumber.gltf', fit: 1.8 },
  { id: 'hoguera', name: 'Hoguera', category: 'Exterior', size: 1 },
  { id: 'tienda', name: 'Tienda', category: 'Exterior', size: 2, model: 'hexagon/tent.gltf', fit: 1.9 },
  { id: 'carro', name: 'Carro', category: 'Exterior', size: 2 },
  { id: 'carretilla', name: 'Carretilla', category: 'Exterior', size: 1, model: 'hexagon/wheelbarrow.gltf', fit: 0.95 },
  { id: 'armero', name: 'Armero', category: 'Exterior', size: 1, model: 'hexagon/weaponrack.gltf', fit: 0.95 },
  { id: 'diana', name: 'Diana', category: 'Exterior', size: 1, model: 'hexagon/target.gltf', fit: 0.8 },
  { id: 'pozo', name: 'Pozo', category: 'Exterior', size: 1 },
  { id: 'valla', name: 'Valla', category: 'Exterior', size: 2, model: 'halloween/fence.gltf', fit: 1.95 },
  { id: 'calabaza', name: 'Calabaza', category: 'Exterior', size: 1, model: 'halloween/pumpkin_orange_jackolantern.gltf', fit: 0.6 },
  { id: 'seta', name: 'Setas', category: 'Exterior', size: 1 },
  { id: 'fuente', name: 'Fuente', category: 'Exterior', size: 2 },
];

export const PROP_BY_ID = new Map(PROPS.map((p) => [p.id, p]));
