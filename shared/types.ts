// Modelo de datos compartido entre servidor y cliente.

export type Ability = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
export const ABILITIES: Ability[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export type Abilities = Record<Ability, number>;

export interface Attack {
  id: string;
  name: string;
  toHit: number;
  damage: string; // expresión de dados, p. ej. "1d8+3"
  damageType: string;
}

export interface Character {
  id: string;
  name: string;
  player: string; // nombre del jugador que la controla ('' = PNJ del DM)
  race: string;
  className: string;
  level: number;
  ac: number;
  maxHp: number;
  hp: number;
  tempHp: number;
  speed: number;
  abilities: Abilities;
  saveProficiencies: Ability[];
  attacks: Attack[];
  color: string;
  imageUrl: string;
  notes: string;
  updatedAt: number;
}

export interface MonsterAction {
  name: string;
  text: string;
  toHit?: number;
  damage?: string;
}

export interface Monster {
  id: string;
  name: string;
  size: 'Diminuto' | 'Pequeño' | 'Mediano' | 'Grande' | 'Enorme' | 'Gargantuesco';
  type: string;
  ac: number;
  hp: number;
  hpFormula: string;
  speed: string;
  abilities: Abilities;
  cr: string;
  xp: number;
  traits: string;
  actions: MonsterAction[];
  custom?: boolean;
}

export type TokenKind = 'pc' | 'npc' | 'monster' | 'object';

export interface Token {
  id: string;
  name: string;
  kind: TokenKind;
  refId: string | null; // personaje o monstruo de origen
  owner: string; // nombre del jugador que puede moverla ('' = solo DM)
  color: string;
  imageUrl: string;
  x: number; // celda
  y: number;
  size: number; // en casillas (1 = mediano, 2 = grande...)
  /** Id de atrezo (shared/props.ts) si la ficha es un mueble u objeto de escenario. */
  prop?: string;
  /** Giro en cuartos de vuelta (0–3). */
  rotation?: number;
  onMap: boolean;
  hidden: boolean;
  // combate
  inCombat: boolean;
  initiative: number | null;
  initMod: number;
  hp: number;
  maxHp: number;
  tempHp: number;
  ac: number;
  conditions: string[];
  /** Rondas restantes por estado; se descuentan al empezar el turno de la ficha. Sin entrada = indefinido. */
  condRounds?: Record<string, number>;
  deathSaves: { success: number; fail: number };
  xp: number;
}

export interface CombatState {
  active: boolean;
  round: number;
  turnTokenId: string | null;
  log: string[];
}

export interface MapState {
  background: string; // URL de imagen
  cols: number;
  rows: number;
  cellPx: number;
  showGrid: boolean;
  fogEnabled: boolean;
  revealed: string[]; // celdas "x,y" visibles para jugadores
  feetPerCell: number;
  /** Casillas que ocupa cada repetición de la textura de fondo (0 = imagen estirada a todo el mapa). */
  bgTile?: number;
  /** Terreno pintado por casilla ("x,y" -> id de terreno) encima del fondo. */
  tiles?: Record<string, string>;
}

export interface Note {
  id: string;
  title: string;
  body: string;
  shared: boolean; // visible para jugadores
  updatedAt: number;
}

export interface Journal {
  text: string;
  shared: boolean; // visible para los jugadores
  updatedAt: number;
}

export interface DiceTermResult {
  expr: string;
  rolls: number[];
  kept: number[];
}

export interface RollResult {
  expression: string;
  total: number;
  terms: DiceTermResult[];
  modifier: number;
  crit?: 'hit' | 'miss';
}

export interface ChatMessage {
  id: string;
  at: number;
  author: string;
  isGm: boolean;
  text: string;
  label?: string; // p. ej. "Ataque: Espada larga"
  roll?: RollResult;
  whisper?: boolean; // privado: lo ven quien lo escribe y el DM
  to?: string; // privado del DM para un jugador concreto
  skin?: string; // skin de los dados de la tirada
  system?: boolean;
}

export interface Campaign {
  id: string;
  name: string;
  description: string;
  joinCode: string;
  createdAt: number;
  updatedAt: number;
  characters: Character[];
  monsters: Monster[]; // bestiario personalizado
  tokens: Token[];
  combat: CombatState;
  map: MapState;
  notes: Note[]; // formato antiguo; se fusiona en `journal`
  /** Diario de la campaña: un único documento que escribe el DM. */
  journal?: Journal;
  chat: ChatMessage[];
}

/** Lo que recibe un cliente concreto: sin secretos y filtrado según el rol. */
export interface CampaignView extends Campaign {
  me: { name: string; isGm: boolean };
  online: { name: string; isGm: boolean }[];
}

export interface CampaignSummary {
  id: string;
  name: string;
  description: string;
  joinCode: string;
  updatedAt: number;
  characters: number;
}

// ---- Acciones (cliente -> servidor) ----
export type Action =
  | { type: 'campaign/update'; name?: string; description?: string }
  | { type: 'character/upsert'; character: Character }
  | { type: 'character/delete'; id: string }
  | { type: 'monster/upsert'; monster: Monster }
  | { type: 'monster/delete'; id: string }
  | { type: 'token/addCharacter'; characterId: string; inCombat?: boolean }
  | { type: 'token/addMonster'; monsterId: string; count?: number; inCombat?: boolean; hidden?: boolean }
  | { type: 'token/addCustom'; name: string; kind: TokenKind; hp: number; ac: number; initMod: number; color: string; inCombat: boolean }
  | { type: 'token/addProp'; prop: string; x?: number; y?: number }
  | { type: 'scene/apply'; scene: string }
  | { type: 'terrain/paint'; cells: string[]; terrain: string | null } // null = borrar
  | { type: 'terrain/clear' }
  | { type: 'props/clear' }
  | { type: 'token/update'; id: string; patch: Partial<Token> }
  | { type: 'token/move'; id: string; x: number; y: number }
  | { type: 'token/remove'; id: string }
  | { type: 'token/damage'; id: string; amount: number } // negativo = curar
  | { type: 'combat/rollInitiative'; which: 'all' | 'npcs' }
  | { type: 'combat/start' }
  | { type: 'combat/next' }
  | { type: 'combat/prev' }
  | { type: 'combat/end' }
  | { type: 'combat/clearDefeated' }
  | { type: 'map/update'; patch: Partial<Omit<MapState, 'revealed'>> }
  | { type: 'fog/paint'; cells: string[]; reveal: boolean }
  | { type: 'fog/all'; reveal: boolean }
  | { type: 'note/upsert'; note: Note }
  | { type: 'note/delete'; id: string }
  | { type: 'journal/update'; text?: string; shared?: boolean }
  | { type: 'map/clear' }
  | { type: 'chat/send'; text: string; whisper?: boolean; skin?: string }
  | { type: 'chat/roll'; expression: string; label?: string; whisper?: boolean; skin?: string }
  | { type: 'chat/clear' };

export interface Ping {
  x: number;
  y: number;
  by: string;
  color: string;
}

/** Aviso de tirada (servidor -> clientes) para el sonido y los dados 3D sobre el mapa. */
export interface DiceEvent {
  id: string;
  by: string;
  isGm: boolean;
  public: boolean; // false = solo suena (y, para quien tira y el DM, sin dados en el mapa)
  dice: { sides: number; value: number; dropped: boolean }[];
  total: number | null;
  label: string;
  crit: 'hit' | 'miss' | null;
  skin: string;
}
