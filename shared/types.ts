// Modelo de datos compartido entre servidor y cliente.
import type { Spell } from './spells.ts';

export type Ability = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
export const ABILITIES: Ability[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export type Abilities = Record<Ability, number>;

export interface Attack {
  id: string;
  name: string;
  toHit: number;
  damage: string; // expresión de dados, p. ej. "1d8+3"
  damageType: string;
  range?: number; // pies; sin valor = cuerpo a cuerpo (5)
  longRange?: number;
}

/** Rasgo de clase, raza o dote de una ficha. Si coincide con uno de shared/features.ts, toma de ahí sus reglas. */
export interface CharFeature {
  name: string;
  text?: string;
  source?: string; // «Monje», «Raza», «Dote», «Infusión»…
  uses?: number; // homebrew: usos por descanso
  rest?: 'corto' | 'largo';
}

export interface CharSpell {
  id: string;
  note?: string;
  prepared?: boolean; // false = en su lista, pero sin preparar (no se puede lanzar)
  always?: boolean; // lo da la subclase: siempre preparado
  data?: Spell; // conjuro importado que no está en shared/spells.ts
}

export interface Character {
  id: string;
  name: string;
  player: string; // nombre del jugador que la controla ('' = PNJ del DM)
  race: string;
  className: string;
  subclass?: string;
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
  /** Característica de lanzamiento, conjuros (ids de shared/spells.ts) y espacios por nivel (índice 0 = nivel 1). */
  spellAbility?: Ability;
  spells?: CharSpell[];
  preparedMax?: number; // conjuros que puede preparar (0 o sin valor = se calcula)
  slots?: number[];
  /** Espacios gastados: los cambia el servidor al lanzar o descansar, no la ficha. */
  slotsUsed?: number[];
  /** Rasgos de la ficha. Sin valor = los de su clase, nivel y raza. */
  features?: CharFeature[];
  /** Usos gastados por recurso (ki, furia…): los cambia el servidor, no la ficha. */
  resUsed?: Record<string, number>;
  /** Competencia en habilidades: 0,5 · 1 · 2 (pericia). */
  skills?: Record<string, number>;
  attacksPerAction?: number; // 0 o sin valor = según la clase
  mini?: boolean; // false = en 3D se ve el retrato en vez de la miniatura
  look?: import('./miniLook.ts').MiniLook; // retoques de la miniatura para que se parezca a su retrato
  sourceUrl?: string; // ficha de Nivel20 de la que viene
  items?: Item[];
  coins?: Coins;
  darkvision?: number; // pies de visión en la oscuridad; sin valor = la de su raza
}

export interface Item {
  id: string;
  name: string;
  qty: number;
  weight: number; // kilos por unidad
  note?: string;
}
export interface Coins {
  platino: number;
  oro: number;
  electro: number;
  plata: number;
  cobre: number;
}
/** Botín del grupo, hasta que alguien se lo queda. */
export interface Loot {
  items: Item[];
  coins: Coins;
  shown: boolean; // visible para los jugadores
}

export interface MonsterAction {
  name: string;
  text: string;
  toHit?: number;
  damage?: string;
}

/** Ficha leída de Nivel20, para revisar antes de guardarla. */
export interface Nivel20Preview {
  character: Omit<Character, 'id' | 'player' | 'color' | 'imageUrl' | 'notes' | 'tempHp' | 'updatedAt'>;
  portrait: string; // dirección del retrato en Nivel20
  warnings: string[];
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
  saves?: Partial<Abilities>; // bonificador total de las salvaciones con competencia
  cr: string;
  xp: number;
  traits: string;
  actions: MonsterAction[];
  custom?: boolean;
}

export type TokenKind = 'pc' | 'npc' | 'monster' | 'object';

/** Lo gastado en el turno en curso. La reacción se recupera al empezar el turno propio. */
export interface TurnState {
  action: boolean; // true = gastada
  bonus: boolean;
  reaction: boolean;
  moved: number; // pies recorridos
  extraMove: number; // pies extra (esprintar)
  extraActions: number; // acciones de más (oleada de acción)
  attacks: number; // golpes que quedan de la acción de atacar
  bonusAttacks: number; // golpes que quedan de la acción adicional (ráfaga de golpes)
  attacked: boolean; // ya atacó con su acción
  disengaged?: boolean;
  bonusSpell?: boolean; // lanzó un conjuro como acción adicional: con la acción, solo trucos
  leveledSpell?: boolean;
  undo?: { x: number; y: number; moved: number }; // último movimiento, mientras no haga nada más
}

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
  turn?: TurnState;
  xp: number;
  light?: number; // pies de luz brillante que da (antorcha = 20)
}

export interface CombatState {
  active: boolean;
  round: number;
  turnTokenId: string | null;
  log: string[];
  free?: boolean; // modo libre: sin límite de acciones ni de movimiento
  manual?: boolean; // el daño de los jugadores a los enemigos lo aplica el DM
}

/** Pared o puerta entre dos esquinas de la cuadrícula. */
export interface Wall {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  door?: boolean;
  open?: boolean;
  locked?: boolean; // solo la abre el DM; los jugadores la ven como pared si además es secreta
  secret?: boolean;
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
  walls?: Wall[];
  /** Visión: cada jugador ve solo lo que ve su personaje, según paredes y luz. */
  vision?: boolean;
  light?: 'dia' | 'oscuridad';
  explored?: string[]; // casillas que el grupo ya vio
}

/** Mapa guardado con sus fichas. El que está en juego vive en `map`, `tokens` y `combat`. */
export interface SavedMap {
  id: string;
  name: string;
  map: MapState;
  tokens: Token[];
  combat: CombatState;
}
export interface MapInfo {
  id: string;
  name: string;
  creatures: number;
  size: string;
  active: boolean;
}

export interface Encounter {
  id: string;
  name: string;
  items: { monsterId: string; count: number; hidden?: boolean }[];
}

export interface Ambience {
  tracks: { id: string; volume: number }[]; // id de un ambiente propio o de un archivo subido
}
export interface SoundFile {
  id: string;
  name: string;
  url: string;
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
  applied?: boolean; // tirada de conjuro cuyo resultado ya se aplicó a sus objetivos
  fx?: SpellFx; // efecto de conjuro que se dibuja en el mapa
}

/** Resultado que flota sobre una ficha. */

export interface Pop {
  id: string; // ficha
  text: string;
  kind: 'dano' | 'cura' | 'falla' | 'estado' | 'critico';
}

/** Efecto visual de un conjuro; posiciones en casillas. */
export interface SpellFx {
  name: string;
  by: string;
  kind: 'proyectil' | 'onda' | 'aura';
  color: string;
  from: { x: number; y: number; size: number } | null;
  to: { x: number; y: number; size: number }[];
  radius: number;
  cells?: [number, number][]; // casillas del área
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
  mapId?: string;
  mapName?: string;
  partyMapId?: string; // mapa en el que están los jugadores, si el DM está preparando otro
  maps?: SavedMap[]; // los que no están en juego
  encounters?: Encounter[];
  loot?: Loot;
  sounds?: SoundFile[];
  ambience?: Ambience;
  homebrew?: import('./homebrew.ts').Homebrew; // armas, objetos, razas, clases, conjuros y rasgos propios
}

/** Lo que recibe un cliente concreto: sin secretos y filtrado según el rol. */
export interface CampaignView extends Campaign {
  me: { name: string; isGm: boolean };
  online: { name: string; isGm: boolean }[];
  mapList?: MapInfo[]; // solo DM
  undo?: string; // qué se desharía (solo DM)
  redo?: string;
  seen?: string[]; // casillas que ve ahora este jugador (con la visión activada)
  pinned?: string[]; // jugadores con PIN, en minúsculas (solo DM)
  hasPin?: boolean; // si este jugador protegió su nombre con PIN
}

export interface CampaignSummary {
  id: string;
  name: string;
  description: string;
  joinCode: string;
  updatedAt: number;
  characters: number;
  /** Lo justo para mostrar quién juega en la lista de campañas */
  roster?: { name: string; imageUrl?: string; color: string; className: string; level: number; player: string }[];
}

// ---- Acciones (cliente -> servidor) ----
export type RollMode = 'normal' | 'ventaja' | 'desventaja';

export type Action =
  | { type: 'campaign/update'; name?: string; description?: string }
  | { type: 'character/upsert'; character: Character }
  | { type: 'character/delete'; id: string }
  | { type: 'homebrew/save'; kind: import('./homebrew.ts').HbKind; entry: { id?: string } & Record<string, unknown> }
  | { type: 'homebrew/delete'; kind: import('./homebrew.ts').HbKind; id: string }
  | { type: 'monster/upsert'; monster: Monster }
  | { type: 'monster/delete'; id: string }
  | { type: 'token/addCharacter'; characterId: string; inCombat?: boolean; x?: number; y?: number }
  | { type: 'token/addMonster'; monsterId: string; count?: number; inCombat?: boolean; hidden?: boolean; x?: number; y?: number }
  | { type: 'token/addCustom'; name: string; kind: TokenKind; hp: number; ac: number; initMod: number; color: string; inCombat: boolean }
  | { type: 'token/addProp'; prop: string; x?: number; y?: number }
  | { type: 'scene/apply'; scene: string }
  | { type: 'terrain/paint'; cells: string[]; terrain: string | null } // null = borrar
  | { type: 'terrain/clear' }
  | { type: 'props/clear' }
  | { type: 'token/update'; id: string; patch: Partial<Token> }
  | { type: 'token/move'; id: string; x: number; y: number; force?: boolean } // force: el DM recoloca sin gastar movimiento
  | { type: 'token/remove'; id: string }
  | { type: 'token/duplicate'; id: string }
  | { type: 'tokens/move'; ids: string[]; dx: number; dy: number }
  | { type: 'tokens/bulk'; ids: string[]; op: 'damage' | 'hide' | 'show' | 'combat' | 'nocombat' | 'condition' | 'remove'; amount?: number; condition?: string }
  | { type: 'walls/add'; walls: Omit<Wall, 'id'>[] }
  | { type: 'walls/update'; id: string; patch: Partial<Pick<Wall, 'door' | 'open' | 'locked' | 'secret'>> }
  | { type: 'walls/remove'; id: string }
  | { type: 'walls/clear' }
  | { type: 'door/toggle'; id: string }
  | { type: 'maps/add'; name: string; copy?: boolean }
  | { type: 'maps/switch'; id: string; bring: boolean }
  | { type: 'maps/rename'; id: string; name: string }
  | { type: 'maps/remove'; id: string }
  | { type: 'encounter/save'; encounter: Encounter }
  | { type: 'encounter/remove'; id: string }
  | { type: 'encounter/place'; id: string; x?: number; y?: number }
  | { type: 'loot/add'; item: Partial<Item> }
  | { type: 'loot/remove'; id: string }
  | { type: 'loot/update'; coins?: Coins; shown?: boolean }
  | { type: 'loot/take'; id: string; characterId: string; qty?: number }
  | { type: 'loot/split'; characterIds: string[] }
  | { type: 'item/give'; from: string; id: string; to: string; qty?: number }
  | { type: 'sound/set'; tracks: Ambience['tracks'] }
  | { type: 'sound/add'; name: string; url: string }
  | { type: 'sound/remove'; id: string }
  | { type: 'history/undo' }
  | { type: 'history/redo' }
  | { type: 'token/damage'; id: string; amount: number } // negativo = curar
  | { type: 'combat/rollInitiative'; which: 'all' | 'npcs' }
  | { type: 'combat/start' }
  | { type: 'combat/next' }
  | { type: 'combat/prev' }
  | { type: 'combat/end' }
  | { type: 'combat/clearDefeated' }
  | { type: 'combat/free'; free?: boolean; manual?: boolean }
  | { type: 'turn/act'; tokenId: string; act: string; targets?: string[]; whisper?: boolean; skin?: string }
  | { type: 'turn/attack'; tokenId: string; attack: string; targetId?: string; as: 'accion' | 'adicional' | 'reaccion'; mode?: RollMode; whisper?: boolean; skin?: string }
  | { type: 'turn/spend'; tokenId: string; what: 'action' | 'bonus' | 'reaction'; used: boolean }
  | { type: 'turn/undoMove'; tokenId: string }
  | { type: 'feature/use'; characterId: string; feature: string; targets?: string[]; amount?: number; whisper?: boolean; skin?: string }
  | { type: 'resource/set'; characterId: string; resource: string; used: number }
  | { type: 'map/update'; patch: Partial<Omit<MapState, 'revealed'>> }
  | { type: 'fog/paint'; cells: string[]; reveal: boolean }
  | { type: 'fog/all'; reveal: boolean }
  | { type: 'note/upsert'; note: Note }
  | { type: 'note/delete'; id: string }
  | { type: 'journal/update'; text?: string; shared?: boolean }
  | { type: 'map/clear' }
  | { type: 'chat/send'; text: string; whisper?: boolean; skin?: string }
  | { type: 'chat/roll'; expression: string; label?: string; whisper?: boolean; skin?: string }
  | { type: 'chat/clear' }
  | { type: 'spell/cast'; characterId: string; spellId: string; slot?: number; targets?: string[]; at?: { x: number; y: number }; mode?: RollMode; whisper?: boolean; skin?: string }
  | { type: 'spell/slot'; characterId: string; level: number; used: number }
  | { type: 'character/rest'; characterId: string; kind?: 'corto' | 'largo'; dice?: number };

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
