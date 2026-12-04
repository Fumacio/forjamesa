import { nanoid } from 'nanoid';
import type { Action, Campaign, ChatMessage, Token, CampaignView } from '../shared/types.ts';
import { roll as rollDice, DiceError, type Rng, formatMod } from '../shared/dice.ts';
import { abilityMod, SIZE_CELLS, TOKEN_COLORS } from '../shared/rules.ts';
import { SRD_MONSTERS } from '../shared/srd.ts';
import { PROP_BY_ID } from '../shared/props.ts';
import { skinById } from '../shared/diceSkins.ts';
import { SCENE_BY_ID, TERRAINS, terrainUrl } from '../shared/terrains.ts';

export interface Actor {
  name: string;
  isGm: boolean;
}

export class ActionError extends Error {}

const MAX_CHAT = 300;
const MAX_LOG = 100;

export function newCampaign(name: string, description: string): Campaign {
  const now = Date.now();
  return {
    id: nanoid(10),
    name: name.trim().slice(0, 80) || 'Nueva campaña',
    description: description.trim().slice(0, 500),
    joinCode: nanoid(6).toUpperCase().replace(/[-_]/g, 'X'),
    createdAt: now,
    updatedAt: now,
    characters: [],
    monsters: [],
    tokens: [],
    combat: { active: false, round: 0, turnTokenId: null, log: [] },
    map: {
      background: '/textures/mazmorra.jpg', bgTile: 4, cols: 30, rows: 20, cellPx: 64,
      showGrid: true, fogEnabled: false, revealed: [], feetPerCell: 5,
    },
    notes: [],
    journal: { text: '', shared: false, updatedAt: now },
    chat: [],
  };
}

const clampInt = (n: unknown, min: number, max: number, fallback = min) => {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
};

function pushChat(c: Campaign, msg: Omit<ChatMessage, 'id' | 'at'>) {
  c.chat.push({ id: nanoid(8), at: Date.now(), ...msg });
  if (c.chat.length > MAX_CHAT) c.chat.splice(0, c.chat.length - MAX_CHAT);
}

function log(c: Campaign, text: string) {
  c.combat.log.push(text);
  if (c.combat.log.length > MAX_LOG) c.combat.log.splice(0, c.combat.log.length - MAX_LOG);
}

function sys(c: Campaign, text: string) {
  pushChat(c, { author: 'Mesa', isGm: true, text, system: true });
}

/** Orden de iniciativa: mayor iniciativa, luego mayor modificador, luego nombre. */
export function initiativeOrder(c: Campaign): Token[] {
  return c.tokens
    .filter((t) => t.inCombat)
    .sort((a, b) => (b.initiative ?? -99) - (a.initiative ?? -99) || b.initMod - a.initMod || a.name.localeCompare(b.name));
}

function freeCell(c: Campaign): { x: number; y: number } {
  const used = new Set(c.tokens.filter((t) => t.onMap).map((t) => `${t.x},${t.y}`));
  const cx = Math.floor(c.map.cols / 2);
  const cy = Math.floor(c.map.rows / 2);
  for (let r = 0; r < Math.max(c.map.cols, c.map.rows); r++) {
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x >= 0 && y >= 0 && x < c.map.cols && y < c.map.rows && !used.has(`${x},${y}`)) return { x, y };
      }
  }
  return { x: 0, y: 0 };
}

function baseToken(c: Campaign, partial: Partial<Token> & Pick<Token, 'name' | 'kind'>): Token {
  const pos = freeCell(c);
  return {
    id: nanoid(8),
    refId: null,
    owner: '',
    color: TOKEN_COLORS[c.tokens.length % TOKEN_COLORS.length],
    imageUrl: '',
    x: pos.x,
    y: pos.y,
    size: 1,
    onMap: true,
    hidden: false,
    inCombat: true,
    initiative: null,
    initMod: 0,
    hp: 10,
    maxHp: 10,
    tempHp: 0,
    ac: 10,
    conditions: [],
    deathSaves: { success: 0, fail: 0 },
    xp: 0,
    ...partial,
  };
}

function findToken(c: Campaign, id: string) {
  const t = c.tokens.find((x) => x.id === id);
  if (!t) throw new ActionError('Ficha no encontrada');
  return t;
}

function canControlToken(t: Token, actor: Actor) {
  return actor.isGm || (t.owner !== '' && t.owner.toLowerCase() === actor.name.toLowerCase());
}

function requireGm(actor: Actor) {
  if (!actor.isGm) throw new ActionError('Solo el Dungeon Master puede hacer eso');
}

function syncCharacterFromToken(c: Campaign, t: Token) {
  if (t.kind !== 'pc' || !t.refId) return;
  const ch = c.characters.find((x) => x.id === t.refId);
  if (ch) {
    ch.hp = t.hp;
    ch.tempHp = t.tempHp;
  }
}

function applyDamage(c: Campaign, t: Token, amount: number) {
  if (amount > 0) {
    let dmg = amount;
    const absorbed = Math.min(t.tempHp, dmg);
    t.tempHp -= absorbed;
    dmg -= absorbed;
    const before = t.hp;
    t.hp = Math.max(0, t.hp - dmg);
    log(c, `${t.name} recibe ${amount} de daño (${before} → ${t.hp} PG).`);
    if (t.hp === 0 && before > 0) {
      log(c, `☠ ${t.name} cae a 0 PG.`);
      if (!t.conditions.includes('Inconsciente') && t.kind === 'pc') t.conditions.push('Inconsciente');
    }
    if (t.conditions.includes('Concentración') && amount > 0) {
      sys(c, `${t.name} debe hacer una salvación de CON CD ${Math.max(10, Math.floor(amount / 2))} para mantener la concentración.`);
    }
  } else if (amount < 0) {
    const before = t.hp;
    t.hp = Math.min(t.maxHp, t.hp - amount);
    if (before === 0 && t.hp > 0) {
      t.conditions = t.conditions.filter((x) => x !== 'Inconsciente');
      t.deathSaves = { success: 0, fail: 0 };
    }
    log(c, `${t.name} recupera ${-amount} PG (${before} → ${t.hp}).`);
  }
  syncCharacterFromToken(c, t);
}

function doRoll(c: Campaign, actor: Actor, expression: string, rng: Rng, label?: string, whisper?: boolean, skin?: string) {
  try {
    const r = rollDice(expression, rng);
    pushChat(c, { author: actor.name, isGm: actor.isGm, text: '', roll: r, label: label?.slice(0, 80), whisper: !!whisper, skin: skinById(skin).id });
    return r;
  } catch (e) {
    if (e instanceof DiceError) throw new ActionError(e.message);
    throw e;
  }
}

/**
 * Aplica una acción sobre la campaña (muta `c`). Lanza ActionError si no está permitida.
 * Devuelve true si hay que persistir/emitir.
 */
export function applyAction(c: Campaign, action: Action, actor: Actor, rng: Rng): boolean {
  ensureJournal(c);
  switch (action.type) {
    case 'journal/update': {
      requireGm(actor);
      if (action.text !== undefined) c.journal!.text = String(action.text).slice(0, 200_000);
      if (action.shared !== undefined) c.journal!.shared = !!action.shared;
      c.journal!.updatedAt = Date.now();
      break;
    }
    case 'map/clear': {
      requireGm(actor);
      // Deja el tablero vacío: sin fichas, atrezo, terreno pintado ni niebla revelada
      c.tokens = [];
      c.map.tiles = {};
      c.map.revealed = [];
      c.combat = { active: false, round: 0, turnTokenId: null, log: [] };
      break;
    }
    case 'campaign/update': {
      requireGm(actor);
      if (action.name !== undefined) c.name = String(action.name).slice(0, 80) || c.name;
      if (action.description !== undefined) c.description = String(action.description).slice(0, 500);
      break;
    }

    // ---------- Personajes ----------
    case 'character/upsert': {
      const incoming = action.character;
      const existing = c.characters.find((x) => x.id === incoming.id);
      const ownsIt = (p: string) => p !== '' && p.toLowerCase() === actor.name.toLowerCase();
      if (!actor.isGm) {
        if (existing && !ownsIt(existing.player)) throw new ActionError('Solo puedes editar tus propias fichas');
        if (!ownsIt(incoming.player)) incoming.player = actor.name;
      }
      const ch = {
        ...incoming,
        id: existing ? existing.id : nanoid(8),
        name: String(incoming.name || 'Sin nombre').slice(0, 60),
        level: clampInt(incoming.level, 1, 20, 1),
        maxHp: clampInt(incoming.maxHp, 1, 9999, 10),
        ac: clampInt(incoming.ac, 0, 40, 10),
        updatedAt: Date.now(),
      };
      ch.hp = clampInt(incoming.hp, 0, ch.maxHp, ch.maxHp);
      if (existing) Object.assign(existing, ch);
      else c.characters.push(ch);
      // Mantener fichas del tablero sincronizadas
      for (const t of c.tokens.filter((t) => t.refId === ch.id && t.kind === 'pc')) {
        t.name = ch.name;
        t.maxHp = ch.maxHp;
        t.hp = ch.hp;
        t.tempHp = ch.tempHp;
        t.ac = ch.ac;
        t.color = ch.color;
        t.imageUrl = ch.imageUrl;
        t.owner = ch.player;
        t.initMod = abilityMod(ch.abilities.dex);
      }
      break;
    }
    case 'character/delete': {
      const ch = c.characters.find((x) => x.id === action.id);
      if (!ch) return false;
      if (!actor.isGm && ch.player.toLowerCase() !== actor.name.toLowerCase()) throw new ActionError('No es tu ficha');
      c.characters = c.characters.filter((x) => x.id !== action.id);
      c.tokens = c.tokens.filter((t) => !(t.kind === 'pc' && t.refId === action.id));
      break;
    }

    // ---------- Bestiario ----------
    case 'monster/upsert': {
      requireGm(actor);
      const m = { ...action.monster, custom: true, name: String(action.monster.name || 'Criatura').slice(0, 60) };
      if (!m.id || m.id.startsWith('srd-')) m.id = nanoid(8);
      const i = c.monsters.findIndex((x) => x.id === m.id);
      if (i >= 0) c.monsters[i] = m;
      else c.monsters.push(m);
      break;
    }
    case 'monster/delete': {
      requireGm(actor);
      c.monsters = c.monsters.filter((x) => x.id !== action.id);
      break;
    }

    // ---------- Fichas en mesa ----------
    case 'token/addCharacter': {
      const ch = c.characters.find((x) => x.id === action.characterId);
      if (!ch) throw new ActionError('Personaje no encontrado');
      if (!actor.isGm && ch.player.toLowerCase() !== actor.name.toLowerCase()) throw new ActionError('No es tu personaje');
      const existing = c.tokens.find((t) => t.kind === 'pc' && t.refId === ch.id);
      if (existing) {
        existing.onMap = true;
        if (action.inCombat !== undefined) existing.inCombat = action.inCombat;
        break;
      }
      c.tokens.push(
        baseToken(c, {
          name: ch.name, kind: 'pc', refId: ch.id, owner: ch.player, color: ch.color, imageUrl: ch.imageUrl,
          hp: ch.hp, maxHp: ch.maxHp, tempHp: ch.tempHp, ac: ch.ac, initMod: abilityMod(ch.abilities.dex),
          inCombat: action.inCombat ?? true,
        }),
      );
      break;
    }
    case 'token/addMonster': {
      requireGm(actor);
      const m = [...SRD_MONSTERS, ...c.monsters].find((x) => x.id === action.monsterId);
      if (!m) throw new ActionError('Monstruo no encontrado');
      const count = clampInt(action.count ?? 1, 1, 20, 1);
      const sameName = c.tokens.filter((t) => t.refId === m.id).length;
      for (let i = 0; i < count; i++) {
        let hp = m.hp;
        try {
          hp = Math.max(1, rollDice(m.hpFormula, rng).total);
        } catch {
          /* usa PG medios */
        }
        c.tokens.push(
          baseToken(c, {
            name: count + sameName > 1 ? `${m.name} ${sameName + i + 1}` : m.name,
            kind: 'monster', refId: m.id, hp, maxHp: hp, ac: m.ac, initMod: abilityMod(m.abilities.dex),
            size: SIZE_CELLS[m.size] ?? 1, color: '#e86a6a', xp: m.xp,
            inCombat: action.inCombat ?? true, hidden: !!action.hidden,
          }),
        );
      }
      break;
    }
    case 'token/addCustom': {
      requireGm(actor);
      c.tokens.push(
        baseToken(c, {
          name: String(action.name || 'Ficha').slice(0, 60), kind: action.kind,
          hp: clampInt(action.hp, 0, 9999, 10), maxHp: clampInt(action.hp, 1, 9999, 10), ac: clampInt(action.ac, 0, 40, 10),
          initMod: clampInt(action.initMod, -10, 20, 0), color: action.color, inCombat: action.inCombat,
        }),
      );
      break;
    }
    case 'token/addProp': {
      requireGm(actor);
      const def = PROP_BY_ID.get(action.prop);
      if (!def) throw new ActionError('Ese objeto no existe');
      const t = baseToken(c, {
        name: def.name, kind: 'object', prop: def.id, size: def.size, color: '#8a6a48', inCombat: false,
        hp: 1, maxHp: 1, rotation: 0,
      });
      if (action.x !== undefined && action.y !== undefined) {
        t.x = clampInt(action.x, 0, c.map.cols - def.size);
        t.y = clampInt(action.y, 0, c.map.rows - def.size);
      }
      c.tokens.push(t);
      break;
    }
    case 'scene/apply': {
      requireGm(actor);
      const scene = SCENE_BY_ID.get(action.scene);
      if (!scene) throw new ActionError('Esa escena no existe');
      const terrain = TERRAINS.find((x) => x.id === scene.terrain)!;
      Object.assign(c.map, { cols: scene.cols, rows: scene.rows, background: terrainUrl(terrain.id), bgTile: terrain.tile, revealed: [], tiles: {} });
      // Sustituye el atrezo; las demás fichas se quedan dentro del nuevo mapa
      c.tokens = c.tokens.filter((t) => !t.prop);
      for (const t of c.tokens) {
        t.x = Math.min(t.x, scene.cols - t.size);
        t.y = Math.min(t.y, scene.rows - t.size);
      }
      for (const [id, x, y, rot] of scene.props) {
        const def = PROP_BY_ID.get(id);
        if (!def) continue;
        c.tokens.push(
          baseToken(c, {
            name: def.name, kind: 'object', prop: def.id, size: def.size, color: '#8a6a48', inCombat: false, hp: 1, maxHp: 1,
            rotation: rot ?? 0, x: clampInt(x, 0, scene.cols - def.size), y: clampInt(y, 0, scene.rows - def.size),
          }),
        );
      }
      sys(c, `🗺 Escena: ${scene.name}.`);
      break;
    }
    case 'props/clear': {
      requireGm(actor);
      c.tokens = c.tokens.filter((t) => !t.prop);
      break;
    }
    case 'token/update': {
      const t = findToken(c, action.id);
      if (!canControlToken(t, actor)) throw new ActionError('No controlas esa ficha');
      const p = action.patch;
      const allowedForPlayer: (keyof Token)[] = ['conditions', 'condRounds', 'rotation', 'deathSaves', 'initiative', 'tempHp', 'hp'];
      for (const key of Object.keys(p) as (keyof Token)[]) {
        if (key === 'id' || key === 'refId') continue;
        if (!actor.isGm && !allowedForPlayer.includes(key)) continue;
        // @ts-expect-error asignación dinámica controlada
        t[key] = p[key];
      }
      if (p.maxHp !== undefined) t.maxHp = clampInt(p.maxHp, 1, 9999, t.maxHp);
      if (p.hp !== undefined) t.hp = clampInt(p.hp, 0, t.maxHp, t.hp);
      if (p.size !== undefined) t.size = clampInt(p.size, 1, 6, 1);
      if (p.rotation !== undefined) t.rotation = ((clampInt(p.rotation, -100, 100, 0) % 4) + 4) % 4;
      if (p.prop !== undefined && !PROP_BY_ID.has(String(p.prop))) delete t.prop;
      if (p.condRounds !== undefined || p.conditions !== undefined) {
        // Solo duraciones válidas y de estados que la ficha tiene
        const clean: Record<string, number> = {};
        for (const [k, v] of Object.entries(t.condRounds ?? {})) {
          const n = clampInt(v, 0, 100, 0);
          if (n > 0 && t.conditions.includes(k)) clean[k] = n;
        }
        t.condRounds = clean;
      }
      syncCharacterFromToken(c, t);
      break;
    }
    case 'token/move': {
      const t = findToken(c, action.id);
      if (!canControlToken(t, actor)) throw new ActionError('No controlas esa ficha');
      t.x = clampInt(action.x, 0, c.map.cols - 1);
      t.y = clampInt(action.y, 0, c.map.rows - 1);
      t.onMap = true;
      break;
    }
    case 'token/remove': {
      requireGm(actor);
      if (c.combat.turnTokenId === action.id) advanceTurn(c, 1);
      c.tokens = c.tokens.filter((t) => t.id !== action.id);
      if (c.combat.turnTokenId === action.id) c.combat.turnTokenId = null;
      break;
    }
    case 'token/damage': {
      const t = findToken(c, action.id);
      if (!actor.isGm && !canControlToken(t, actor)) throw new ActionError('Solo el DM aplica daño a otros');
      applyDamage(c, t, Math.round(Number(action.amount) || 0));
      break;
    }

    // ---------- Combate ----------
    case 'combat/rollInitiative': {
      const targets = c.tokens.filter(
        (t) => t.inCombat && (action.which === 'all' ? actor.isGm || canControlToken(t, actor) : t.kind !== 'pc' && actor.isGm),
      );
      if (!actor.isGm && action.which !== 'all') throw new ActionError('Solo el DM');
      const lines: string[] = [];
      for (const t of targets) {
        const r = rollDice(`1d20${formatMod(t.initMod)}`, rng);
        t.initiative = r.total;
        lines.push(`${t.name}: ${r.total}`);
      }
      if (lines.length) sys(c, `🎲 Iniciativa — ${lines.join(' · ')}`);
      break;
    }
    case 'combat/start': {
      requireGm(actor);
      const order = initiativeOrder(c);
      if (!order.length) throw new ActionError('No hay combatientes');
      for (const t of order) {
        if (t.initiative === null) t.initiative = rollDice(`1d20${formatMod(t.initMod)}`, rng).total;
      }
      const sorted = initiativeOrder(c);
      c.combat = { active: true, round: 1, turnTokenId: sorted[0].id, log: [] };
      log(c, '⚔ ¡Comienza el combate! Ronda 1.');
      sys(c, `⚔ ¡Comienza el combate! Turno de ${sorted[0].name}.`);
      break;
    }
    case 'combat/next':
    case 'combat/prev': {
      const current = c.tokens.find((t) => t.id === c.combat.turnTokenId);
      // El jugador puede terminar su propio turno
      if (!actor.isGm && !(action.type === 'combat/next' && current && canControlToken(current, actor)))
        throw new ActionError('Solo el DM controla los turnos');
      if (!c.combat.active) throw new ActionError('No hay combate activo');
      advanceTurn(c, action.type === 'combat/next' ? 1 : -1);
      break;
    }
    case 'combat/end': {
      requireGm(actor);
      const xp = c.tokens.filter((t) => t.inCombat && t.kind === 'monster' && t.hp === 0).reduce((a, t) => a + t.xp, 0);
      const pcs = c.tokens.filter((t) => t.inCombat && t.kind === 'pc').length;
      c.combat = { active: false, round: 0, turnTokenId: null, log: c.combat.log };
      log(c, '🏁 Fin del combate.');
      sys(c, `🏁 Fin del combate.${xp && pcs ? ` ${xp} PX de enemigos derrotados (${Math.floor(xp / pcs)} PX por personaje).` : ''}`);
      for (const t of c.tokens) t.initiative = null;
      break;
    }
    case 'combat/clearDefeated': {
      requireGm(actor);
      c.tokens = c.tokens.filter((t) => !(t.kind === 'monster' && t.hp === 0));
      break;
    }

    // ---------- Mapa y niebla ----------
    case 'map/update': {
      requireGm(actor);
      const p = action.patch;
      if (p.background !== undefined) c.map.background = String(p.background).slice(0, 500);
      if (p.cols !== undefined) c.map.cols = clampInt(p.cols, 5, 120, 30);
      if (p.rows !== undefined) c.map.rows = clampInt(p.rows, 5, 120, 20);
      if (p.cellPx !== undefined) c.map.cellPx = clampInt(p.cellPx, 24, 200, 64);
      if (p.feetPerCell !== undefined) c.map.feetPerCell = clampInt(p.feetPerCell, 1, 100, 5);
      if (p.bgTile !== undefined) c.map.bgTile = clampInt(p.bgTile, 0, 20, 0);
      if (p.showGrid !== undefined) c.map.showGrid = !!p.showGrid;
      if (p.fogEnabled !== undefined) c.map.fogEnabled = !!p.fogEnabled;
      for (const t of c.tokens) {
        t.x = Math.min(t.x, c.map.cols - 1);
        t.y = Math.min(t.y, c.map.rows - 1);
      }
      pruneOutside(c);
      break;
    }
    case 'terrain/paint': {
      requireGm(actor);
      if (action.terrain !== null && !TERRAINS.some((x) => x.id === action.terrain)) throw new ActionError('Ese terreno no existe');
      const tiles = { ...(c.map.tiles ?? {}) };
      for (const cell of action.cells.slice(0, 5000)) {
        const m = /^(\d+),(\d+)$/.exec(cell);
        if (!m || Number(m[1]) >= c.map.cols || Number(m[2]) >= c.map.rows) continue;
        if (action.terrain === null) delete tiles[cell];
        else tiles[cell] = action.terrain;
      }
      c.map.tiles = tiles;
      break;
    }
    case 'terrain/clear': {
      requireGm(actor);
      c.map.tiles = {};
      break;
    }
    case 'fog/paint': {
      requireGm(actor);
      const set = new Set(c.map.revealed);
      for (const cell of action.cells.slice(0, 5000)) {
        if (!/^\d+,\d+$/.test(cell)) continue;
        if (action.reveal) set.add(cell);
        else set.delete(cell);
      }
      c.map.revealed = [...set];
      break;
    }
    case 'fog/all': {
      requireGm(actor);
      c.map.revealed = action.reveal
        ? Array.from({ length: c.map.cols * c.map.rows }, (_, i) => `${i % c.map.cols},${Math.floor(i / c.map.cols)}`)
        : [];
      break;
    }

    // ---------- Notas ----------
    case 'note/upsert': {
      requireGm(actor);
      const n = { ...action.note, title: String(action.note.title || 'Sin título').slice(0, 120), updatedAt: Date.now() };
      if (!n.id) n.id = nanoid(8);
      const i = c.notes.findIndex((x) => x.id === n.id);
      if (i >= 0) c.notes[i] = n;
      else c.notes.unshift(n);
      break;
    }
    case 'note/delete': {
      requireGm(actor);
      c.notes = c.notes.filter((x) => x.id !== action.id);
      break;
    }

    // ---------- Chat y dados ----------
    case 'chat/send': {
      const text = String(action.text || '').trim().slice(0, 1000);
      if (!text) return false;
      const cmd = /^\/(r|roll|gr|w)\s+(.+)$/i.exec(text);
      if (cmd) {
        const op = cmd[1].toLowerCase();
        if (op === 'w') {
          // El DM puede escribir a un jugador concreto con /w Nombre: mensaje
          const dm = actor.isGm ? /^([^:]{1,32}):\s*([\s\S]+)$/.exec(cmd[2]) : null;
          pushChat(c, { author: actor.name, isGm: actor.isGm, text: dm ? dm[2] : cmd[2], whisper: true, to: dm ? dm[1].trim() : undefined });
        }
        else {
          const [expr, ...rest] = cmd[2].split('#');
          doRoll(c, actor, expr, rng, rest.join('#').trim() || undefined, op === 'gr' || action.whisper, action.skin);
        }
      } else {
        pushChat(c, { author: actor.name, isGm: actor.isGm, text, whisper: !!action.whisper });
      }
      break;
    }
    case 'chat/roll': {
      doRoll(c, actor, action.expression, rng, action.label, action.whisper, action.skin);
      break;
    }
    case 'chat/clear': {
      requireGm(actor);
      c.chat = [];
      break;
    }
    default:
      throw new ActionError('Acción desconocida');
  }
  c.updatedAt = Date.now();
  return true;
}

/** Quita terreno pintado y niebla revelada fuera de los límites del mapa. */
function pruneOutside(c: Campaign) {
  const inside = (k: string) => {
    const [x, y] = k.split(',').map(Number);
    return x < c.map.cols && y < c.map.rows;
  };
  if (c.map.tiles) c.map.tiles = Object.fromEntries(Object.entries(c.map.tiles).filter(([k]) => inside(k)));
  c.map.revealed = c.map.revealed.filter(inside);
}

function advanceTurn(c: Campaign, dir: 1 | -1) {
  const order = initiativeOrder(c);
  if (!order.length) {
    c.combat.turnTokenId = null;
    return;
  }
  let idx = order.findIndex((t) => t.id === c.combat.turnTokenId);
  const fresh = idx < 0;
  if (fresh) idx = 0;
  // Los monstruos y PNJ caídos no tienen turno (los personajes sí: tiran salvaciones de muerte)
  const defeated = (t: Token) => t.kind !== 'pc' && t.maxHp > 0 && t.hp <= 0;
  for (let n = 0; n < order.length; n++) {
    if (!(fresh && n === 0)) {
      idx += dir;
      if (idx >= order.length) {
        idx = 0;
        c.combat.round += 1;
        log(c, `— Ronda ${c.combat.round} —`);
      } else if (idx < 0) {
        idx = order.length - 1;
        c.combat.round = Math.max(1, c.combat.round - 1);
      }
    }
    if (!defeated(order[idx])) break;
  }
  const t = order[idx];
  c.combat.turnTokenId = t.id;
  if (dir === 1) {
    log(c, `▶ Turno de ${t.name}.`);
    tickConditions(c, t);
  }
}

/** Al empezar su turno, los estados con duración pierden una ronda y caducan al llegar a 0. */
function tickConditions(c: Campaign, t: Token) {
  if (!t.condRounds) return;
  const expired: string[] = [];
  for (const [name, rounds] of Object.entries(t.condRounds)) {
    if (rounds <= 1) {
      expired.push(name);
      delete t.condRounds[name];
    } else t.condRounds[name] = rounds - 1;
  }
  if (expired.length) {
    t.conditions = t.conditions.filter((x) => !expired.includes(x));
    const msg = `${t.name} ya no está: ${expired.join(', ')}.`;
    log(c, msg);
    if (!t.hidden) sys(c, `⌛ ${msg}`);
  }
}

/** Campañas antiguas: fusiona las notas sueltas en el diario único. */
export function ensureJournal(c: Campaign) {
  if (c.journal) return;
  const text = c.notes
    .slice()
    .reverse()
    .map((n) => `## ${n.title}\n\n${n.body}`.trim())
    .join('\n\n');
  c.journal = { text, shared: c.notes.some((n) => n.shared), updatedAt: Date.now() };
}

/** 0 = caído, 1 = crítico (≤25 %), 2 = malherido (≤50 %), 3 = herido, 4 = ileso. */
export function healthBucket(t: Pick<Token, 'hp' | 'maxHp'>): number {
  if (t.hp <= 0) return 0;
  const r = t.hp / Math.max(1, t.maxHp);
  return r <= 0.25 ? 1 : r <= 0.5 ? 2 : r < 1 ? 3 : 4;
}

/** Vista filtrada para un cliente: los jugadores no ven fichas ocultas, susurros ajenos ni notas privadas. */
export function viewFor(c: Campaign, actor: Actor, online: Actor[]): CampaignView {
  ensureJournal(c);
  const me = actor.name.toLowerCase();
  const base = {
    ...c,
    me: { name: actor.name, isGm: actor.isGm },
    online: online.map((o) => ({ name: o.name, isGm: o.isGm })),
  };
  if (actor.isGm) return base;
  const hiddenIds = new Set(c.tokens.filter((t) => t.hidden).map((t) => t.id));
  return {
    ...base,
    tokens: c.tokens
      .filter((t) => !t.hidden)
      .map((t) =>
        t.kind === 'monster' || (t.kind === 'npc' && t.owner === '')
          ? { ...t, hp: healthBucket(t), maxHp: -1, ac: -1, tempHp: 0 } // los jugadores solo ven el estado general del enemigo
          : t,
      ),
    combat: {
      ...c.combat,
      turnTokenId: c.combat.turnTokenId && hiddenIds.has(c.combat.turnTokenId) ? null : c.combat.turnTokenId,
    },
    notes: [],
    journal: c.journal?.shared ? c.journal : { text: '', shared: false, updatedAt: c.journal?.updatedAt ?? 0 },
    chat: c.chat.filter((m) => !m.whisper || m.author.toLowerCase() === me || m.to?.toLowerCase() === me),
    monsters: [],
  };
}

export { rollDice };
