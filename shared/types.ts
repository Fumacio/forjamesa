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
  fixed?: { atk: number; dc: number }; // monstruo lanzador: valores de su bloque de estadísticas
  daily?: Record<string, number>; // monstruo lanzador: usos que le quedan de cada conjuro innato (-1 = a voluntad)
  mini?: boolean; // false = en 3D se ve el retrato en vez de la miniatura
  look?: import('./miniLook.ts').MiniLook; // retoques de la miniatura para que se parezca a su retrato
  sourceUrl?: string; // ficha de Nivel20 de la que viene
  items?: Item[];
  coins?: Coins;
  darkvision?: number; // pies de visión en la oscuridad; sin valor = la de su raza
  /** Tarjetas favoritas de la barra: a:ataque, s:conjuro, r:rasgo o b:acción. Las cambia character/fav, no la ficha. */
  favs?: string[];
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
  light?: boolean; // atacó con un arma ligera: puede dar otro golpe con la segunda
  haste?: boolean; // la acción extra es la de Acelerar: un solo golpe y sin conjuros
  legend?: number; // acciones legendarias gastadas desde su turno
  aided?: boolean; // ya usó su golpe extra de este turno
  sneak?: boolean; // ya hizo su ataque furtivo
  once?: string[]; // otros rasgos de una vez por turno ya usados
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
  ally?: boolean; // criatura del bestiario que pelea con el grupo
  summon?: { by: string; calm?: boolean }; // invocada por esa ficha; calm = no puede atacar
  /** Reacciones que no se preguntan: se usan siempre o nunca. */
  auto?: Record<string, 'siempre' | 'nunca'>;
  /** Lo que gastó un monstruo: espacios («n3»), usos por día y acciones que faltan recargar («r:Aliento»). */
  spent?: Record<string, number>;
}

export interface CombatState {
  active: boolean;
  round: number;
  turnTokenId: string | null;
  log: string[];
  free?: boolean; // modo libre: sin límite de acciones ni de movimiento
  manual?: boolean; // el daño de los jugadores a los enemigos lo aplica el DM
}

/** Zona de un conjuro que sigue en el mapa: muros, nubes, auras… */
export interface Zone {
  cells: [number, number][];
  at: { x: number; y: number }; // centro, en casillas
  r: number; // radio en casillas
  follow?: boolean; // se mueve con quien la lanzó
  safe: string[]; // a quiénes no afecta
  also: string[]; // aliados a los que sí afecta, cuando por defecto se salvan
  hit: string[]; // a quiénes ya afectó este turno
}

/** Conjuro activo: lo que dura más que el momento de lanzarlo. */
export interface ActiveEffect {
  id: string;
  spell: string;
  name: string;
  color: string;
  by: string;
  caster: string | null; // ficha que lo mantiene
  level: number;
  conc?: boolean;
  rounds?: number; // las que quedan; bajan al empezar el turno de quien lo lanzó
  atk: number;
  dc: number;
  dice: string;
  rule?: Spell; // solo si el conjuro es propio o importado
  marks?: [string, string][]; // [ficha, estado que le puso]
  summons?: string[];
  n?: number; // duplicados que quedan
  zone?: Zone;
}

export interface ReactionOption {
  id: string;
  name: string;
  text: string;
}
/** Pregunta pendiente: la acción queda en pausa hasta que alguien decida si gasta su reacción. */
export interface Pending {
  id: string;
  key: string; // qué reacción es, para recordar «siempre» o «nunca»
  tokenId: string;
  name: string;
  color: string;
  owner: string;
  hidden?: boolean;
  title: string;
  text: string;
  free?: boolean; // no gasta la reacción
  options: ReactionOption[];
  seconds: number;
  // Para retomarla: la acción original, lo ya contestado y los dados que ya salieron
  action: Action;
  actor: { name: string; isGm: boolean };
  who: string;
  answers: (string | null)[];
  rolls: [number, number][];
}
/** Lo que ve cada uno de esa pregunta: quien decide, las opciones; el resto, a quién se espera. */
export type ReactionAsk = Pick<Pending, 'id' | 'key' | 'name' | 'color' | 'seconds'> & Partial<Pick<Pending, 'tokenId' | 'title' | 'text' | 'free' | 'options'>> & { mine: boolean };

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
  dc?: number; // dificultad de la cerradura, y de encontrarla si es secreta (15 si no se dice)
}

/** Trampa colocada en el mapa. Los jugadores solo reciben las que ya descubrieron. */
export interface Trap {
  id: string;
  name: string;
  x: number;
  y: number;
  size: number; // casillas de lado
  spot: number; // Percepción para notarla
  disarm: number; // CD para desactivarla
  burst?: number; // pies a la redonda; sin valor, solo quien la pisa
  atk?: number; // ataque contra CA, en vez de salvación
  save?: Ability;
  dc?: number;
  onSave?: 'mitad' | 'nada';
  damage?: string;
  damageType?: string;
  condition?: string;
  rounds?: number;
  note?: string;
  again?: boolean; // vuelve a saltar
  seen?: boolean;
  spent?: boolean; // ya saltó o la desactivaron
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
  light?: 'dia' | 'penumbra' | 'oscuridad';
  traps?: Trap[];
  sound?: MapSound;
  explored?: string[]; // casillas que el grupo ya vio
}

/** Mapa guardado con sus fichas. El que está en juego vive en `map`, `tokens` y `combat`. */
export interface SavedMap {
  id: string;
  name: string;
  map: MapState;
  tokens: Token[];
  combat: CombatState;
  effects?: ActiveEffect[];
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
  before?: { id: string; volume: number }[]; // lo que sonaba antes del combate
  tracks: { id: string; volume: number }[]; // id de un ambiente propio o de un archivo subido
}
/** Mezcla que cada mapa pone sola: al llegar el grupo y al empezar un combate. */
export interface MapSound {
  llegar?: Ambience['tracks'];
  combate?: Ambience['tracks'];
}
export interface SoundFile {
  id: string;
  name: string;
  url: string;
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
  kind: 'proyectil' | 'onda' | 'aura' | 'tajo';
  type?: string; // tipo de daño, para dibujar fuego, hielo, rayos…
  color: string;
  from: { x: number; y: number; size: number } | null;
  to: { x: number; y: number; size: number }[];
  radius: number;
  cells?: [number, number][]; // casillas del área
  quiet?: boolean; // sin cartel: ataques y zonas que se repiten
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
  effects?: ActiveEffect[]; // conjuros activos en el mapa en juego
  pending?: Pending; // acción en pausa por una reacción (solo servidor)
  map: MapState;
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
  ask?: ReactionAsk; // reacción por decidir
  seen?: string[]; // casillas que ve ahora este jugador (con la visión activada)
  dim?: string[]; // de esas, las que están en penumbra
  pinned?: string[]; // jugadores con PIN, en minúsculas (solo DM)
  hasRecovery?: boolean; // solo DM: ya creó su código de recuperación
  demo?: boolean; // solo DM: mesa de prueba temporal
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
  | { type: 'character/fav'; characterId: string; key: string; on: boolean }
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
  | { type: 'walls/update'; id: string; patch: Partial<Pick<Wall, 'door' | 'open' | 'locked' | 'secret' | 'dc'>> }
  | { type: 'walls/remove'; id: string }
  | { type: 'walls/clear' }
  | { type: 'door/toggle'; id: string }
  | { type: 'door/force'; id: string; how: 'fuerza' | 'ganzua' }
  | { type: 'traps/add'; trap: Omit<Trap, 'id'> }
  | { type: 'traps/update'; id: string; patch: Partial<Omit<Trap, 'id'>> }
  | { type: 'traps/remove'; id: string }
  | { type: 'trap/trigger'; id: string }
  | { type: 'trap/disarm'; id: string }
  | { type: 'fog/room'; x: number; y: number }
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
  | { type: 'sound/scene'; when: keyof MapSound; tracks: Ambience['tracks'] }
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
  | { type: 'reaction/answer'; id: string; option: string | null; auto?: 'siempre' | 'nunca' }
  | { type: 'effect/use'; id: string; targets?: string[]; at?: { x: number; y: number }; mode?: RollMode; whisper?: boolean; skin?: string }
  | { type: 'effect/end'; id: string }
  | { type: 'turn/act'; tokenId: string; act: string; targets?: string[]; at?: { x: number; y: number }; whisper?: boolean; skin?: string }
  | { type: 'turn/attack'; tokenId: string; attack: string; targetId?: string; as: 'accion' | 'adicional' | 'reaccion'; mode?: RollMode; whisper?: boolean; skin?: string }
  | { type: 'turn/spend'; tokenId: string; what: 'action' | 'bonus' | 'reaction'; used: boolean }
  | { type: 'turn/undoMove'; tokenId: string }
  | { type: 'feature/use'; characterId: string; feature: string; targets?: string[]; amount?: number; whisper?: boolean; skin?: string }
  | { type: 'resource/set'; characterId: string; resource: string; used: number }
  | { type: 'map/update'; patch: Partial<Omit<MapState, 'revealed' | 'sound' | 'traps'>> }
  | { type: 'fog/paint'; cells: string[]; reveal: boolean }
  | { type: 'fog/all'; reveal: boolean }
  | { type: 'journal/update'; text?: string; shared?: boolean }
  | { type: 'map/clear' }
  | { type: 'chat/send'; text: string; whisper?: boolean; skin?: string }
  | { type: 'chat/roll'; expression: string; label?: string; whisper?: boolean; skin?: string }
  | { type: 'chat/clear' }
  | { type: 'spell/cast'; characterId: string; tokenId?: string; spellId: string; slot?: number; pick?: number; targets?: string[]; at?: { x: number; y: number }; mode?: RollMode; whisper?: boolean; skin?: string }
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
