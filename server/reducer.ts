import { customAlphabet, nanoid } from 'nanoid';
import type { Action, Campaign, ChatMessage, Journal, Token, CampaignView } from '../shared/types.ts';
import { roll as rollDice, DiceError, type Rng, formatMod } from '../shared/dice.ts';
import { abilityMod, SIZE_CELLS, TOKEN_COLORS } from '../shared/rules.ts';
import './bestiary.ts';
import { findMonster } from '../shared/srd.ts';
import { PROP_BY_ID } from '../shared/props.ts';
import { skinById } from '../shared/diceSkins.ts';
import { cleanSpell, SPELL_BY_ID } from '../shared/spells.ts';
import { applyHomebrew, cleanEntry, emptyHomebrew, HB_KINDS } from '../shared/homebrew.ts';
import { characterOf, freshTurn, isFoe, limited } from '../shared/turns.ts';
import { cleanCoins, cleanItem } from '../shared/items.ts';
import { dimCells, inCells, visibleCells } from '../shared/vision.ts';
import { resourcesOf } from '../shared/features.ts';
import { CLASS_BY_ID, classLevels, levelIn } from '../shared/classes.ts';
import { casterOf } from '../shared/casters.ts';
import { castSpell } from './spells.ts';
import { exploreAction, publicTrap } from './explore.ts';
import { hasFeature, mindSharpener, resourceLeft, rollSave, useResource, type TurnDeps } from './combat.ts';
import { endEffect, endTurn, settle, startTurn, useEffect } from './effects.ts';
import { askFor, askReaction, PAUSABLE, play } from './play.ts';
import { pop, resetPops } from './pops.ts';
import { battleMusic, explore, freeNear, onPartyMap, tableAction } from './table.ts';
import { act, attack, moveToken, useFeature } from './turns.ts';
import { SCENE_BY_ID, TERRAINS, terrainUrl } from '../shared/terrains.ts';
import { cleanLook } from '../shared/miniLook.ts';

export interface Actor {
  name: string;
  isGm: boolean;
}

export class ActionError extends Error {}

const MAX_CHAT = 300;
const MAX_LOG = 100;

/** Sin letras ni números que se confundan al dictarlo (0 y O, 1 e I). */
const joinCode = customAlphabet('23456789ABCDEFGHJKLMNPQRSTUVWXYZ', 6);

export function newCampaign(name: string, description: string): Campaign {
  const now = Date.now();
  return {
    id: nanoid(10),
    name: name.trim().slice(0, 80) || 'Nueva campaña',
    description: description.trim().slice(0, 500),
    joinCode: joinCode(),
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

/** Coloca la ficha donde se soltó, sin que se salga del mapa. */
function placeAt(c: Campaign, t: Token, at: { x?: number; y?: number }) {
  if (at.x === undefined || at.y === undefined) return;
  t.x = clampInt(at.x, 0, Math.max(0, c.map.cols - t.size));
  t.y = clampInt(at.y, 0, Math.max(0, c.map.rows - t.size));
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

/** Tirada de iniciativa, con ventaja si el rasgo la da. */
const rollInit = (c: Campaign, t: Token, rng: Rng) => rollDice(`${hasFeature(c, t, 'instinto feral') ? '2d20kh1' : '1d20'}${formatMod(t.initMod)}`, rng).total;

/** Lo que evita caer a 0 PG: guarda contra la muerte, aguante de semiorco o furia implacable. */
function lastStand(c: Campaign, t: Token, rng: Rng): string {
  if (t.conditions.includes('Guarda mortal')) {
    t.conditions = t.conditions.filter((x) => x !== 'Guarda mortal');
    return 'guarda contra la muerte';
  }
  const ch = characterOf(c, t);
  if (!ch || t.kind !== 'pc') return '';
  if (hasFeature(c, t, 'aguante incansable') && resourceLeft(ch, 'aguante')) {
    useResource(ch, 'aguante');
    return 'aguante incansable';
  }
  if (t.conditions.includes('Furia') && hasFeature(c, t, 'furia implacable')) {
    const n = t.spent?.implacable ?? 0;
    const s = rollSave(c, t, 'con', 10 + 5 * n, rng);
    t.spent = { ...t.spent, implacable: n + 1 };
    if (s.ok) return `furia implacable, CON ${s.text}`;
  }
  return '';
}

function applyDamage(c: Campaign, t: Token, amount: number, rng: Rng, d?: TurnDeps) {
  if (amount) pop(t, amount > 0 ? 'dano' : 'cura', amount > 0 ? `−${amount}` : `+${-amount}`);
  if (amount > 0) {
    let dmg = amount;
    const absorbed = Math.min(t.tempHp, dmg);
    t.tempHp -= absorbed;
    dmg -= absorbed;
    const before = t.hp;
    t.hp = Math.max(0, t.hp - dmg);
    if (t.hp === 0 && before > 0 && dmg < before + t.maxHp) {
      const why = lastStand(c, t, rng);
      if (why) {
        t.hp = 1;
        sys(c, `💪 ${t.name} aguanta con 1 PG (${why}).`);
      }
    }
    log(c, `${t.name} recibe ${amount} de daño (${before} → ${t.hp} PG).`);
    if (t.hp === 0 && before > 0) {
      log(c, `☠ ${t.name} cae a 0 PG.`);
      if (!t.conditions.includes('Inconsciente') && t.kind === 'pc') t.conditions.push('Inconsciente');
    } else if (before === 0 && dmg > 0 && t.kind === 'pc' && t.deathSaves.fail < 3) {
      t.deathSaves = { ...t.deathSaves, fail: t.deathSaves.fail + 1 };
      sys(c, `${t.name} recibe daño estando a 0 PG: fallo de muerte ${t.deathSaves.fail}/3.`);
    }
    if (t.conditions.includes('Concentración')) {
      const dc = Math.max(10, Math.floor(amount / 2));
      const s = t.hp ? rollSave(c, t, 'con', dc, rng, { d, why: 'Concentración', against: 'Concentración' }) : null;
      if (s && !s.ok && d && mindSharpener(c, t, `Concentración: ${s.text} contra CD ${dc}.`, d)) Object.assign(s, { ok: true, text: `${s.text} · Despejamentes` });
      if (!s?.ok) {
        t.conditions = t.conditions.filter((x) => x !== 'Concentración');
        if (t.condRounds) delete t.condRounds['Concentración'];
      }
      const msg = s ? `${t.name} ${s.ok ? 'mantiene' : 'pierde'} la concentración (CON ${s.text}, CD ${dc}).` : `${t.name} pierde la concentración al caer.`;
      if (t.hidden) log(c, msg);
      else sys(c, msg);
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

const MAX_FAVS = 40;
const cleanFavs = (list: unknown): string[] => (Array.isArray(list) ? [...new Set(list.map((k) => String(k).slice(0, 120)).filter((k) => /^[asrb]:./.test(k)))].slice(0, MAX_FAVS) : []);

/**
 * Aplica una acción sobre la campaña (muta `c`). Lanza ActionError si no está permitida.
 * Devuelve true si hay que persistir/emitir.
 */
export function applyAction(c: Campaign, action: Action, actor: Actor, rng: Rng): boolean {
  applyHomebrew(c.homebrew);
  ensureJournal(c);
  resetPops();
  // Los jugadores juegan en su mapa aunque el DM tenga otro delante
  const here = <T>(who: Actor, fn: () => T) => (who.isGm ? fn() : onPartyMap(c, fn));
  if (action.type === 'reaction/answer') {
    const p = c.pending;
    if (!p || p.id !== action.id) throw new ActionError('Esa reacción ya se decidió');
    if (!actor.isGm && p.owner.toLowerCase() !== actor.name.toLowerCase()) throw new ActionError('No controlas esa ficha');
    const option = action.option && p.options.some((o) => o.id === action.option) ? action.option : null;
    return here(p.actor, () => {
      const t = c.tokens.find((x) => x.id === p.tokenId);
      if (t && (action.auto === 'siempre' || action.auto === 'nunca')) t.auto = { ...t.auto, [p.key]: action.auto };
      return play(c, { ...p, answers: [...p.answers, option] }, rng, run);
    });
  }
  // Estas decisiones del DM dejan sin efecto lo que estaba en pausa
  if (c.pending && /^(combat\/(end|prev|start|free)|map\/clear|scene\/apply|maps\/|character\/rest)/.test(action.type) && actor.isGm) delete c.pending;
  if (!PAUSABLE.has(action.type) || (action.type === 'token/move' && action.force)) return here(actor, () => run(c, action, actor, rng));
  if (c.pending && action.type !== 'token/damage') throw new ActionError(`Falta decidir la reacción de ${c.pending.owner && !c.pending.hidden ? c.pending.name : 'una criatura del DM'}`);
  return here(actor, () => (action.type === 'token/damage' && c.pending ? run(c, action, actor, rng) : play(c, { action, actor, answers: [], rolls: [] }, rng, run)));
}

function run(c: Campaign, action: Action, actor: Actor, rng: Rng): boolean {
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
      c.map.walls = [];
      c.map.traps = [];
      c.map.explored = [];
      c.combat = { active: false, round: 0, turnTokenId: null, log: [], free: c.combat.free, manual: c.combat.manual };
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
      ch.speed = clampInt(incoming.speed, 0, 200, 30);
      if (ch.spells)
        ch.spells = ch.spells.slice(0, 200).flatMap((s) => {
          const base = { id: String(s.id).slice(0, 80), note: s.note ? String(s.note).slice(0, 200) : undefined, prepared: s.prepared === false ? false : undefined, always: s.always || undefined };
          if (SPELL_BY_ID.has(s.id)) return [base];
          const data = cleanSpell(s.data);
          return data ? [{ ...base, id: data.id, data }] : [];
        });
      if (ch.features)
        ch.features = ch.features
          .filter((f) => f?.name)
          .slice(0, 150)
          .map((f) => {
            const uses = clampInt(f.uses, 0, 20, 0);
            return { name: String(f.name).slice(0, 100), text: f.text ? String(f.text).slice(0, 1200) : undefined, source: f.source ? String(f.source).slice(0, 60) : undefined, ...(uses ? { uses, rest: f.rest === 'corto' ? ('corto' as const) : ('largo' as const) } : {}) };
          });
      if (ch.skills) ch.skills = Object.fromEntries(Object.entries(ch.skills).filter(([, v]) => [0.5, 1, 2].includes(Number(v))).map(([k, v]) => [k.slice(0, 40), Number(v)]));
      if (ch.items) ch.items = ch.items.slice(0, 300).map((i) => cleanItem(i, String(i.id || nanoid(8)).slice(0, 40)));
      if (ch.coins) ch.coins = cleanCoins(ch.coins);
      if (ch.darkvision !== undefined) ch.darkvision = clampInt(ch.darkvision, 0, 600, 0);
      ch.look = cleanLook(incoming.look);
      if (ch.attacksPerAction !== undefined) ch.attacksPerAction = clampInt(ch.attacksPerAction, 0, 8, 0);
      ch.resUsed = existing?.resUsed;
      ch.favs = existing ? existing.favs : cleanFavs(incoming.favs);
      if (ch.slots) ch.slots = Array.from({ length: 9 }, (_, i) => clampInt(ch.slots![i], 0, 9, 0));
      // Los espacios gastados no se tocan desde la ficha: podría estar desactualizada
      ch.slotsUsed = existing?.slotsUsed;
      if (existing) {
        // Un campo opcional vaciado en la ficha llega sin valor: hay que borrarlo, no conservar el anterior
        for (const k of ['features', 'preparedMax', 'attacksPerAction', 'subclass', 'mini', 'sourceUrl', 'darkvision', 'look'] as const) if (ch[k] === undefined) delete existing[k];
        Object.assign(existing, ch);
      }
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
    case 'homebrew/save': {
      if (!HB_KINDS.includes(action.kind)) throw new ActionError('Tipo de homebrew desconocido');
      c.homebrew ??= emptyHomebrew();
      const list = c.homebrew[action.kind] as { id: string; author: string }[];
      const old = action.entry?.id ? list.find((x) => x.id === action.entry.id) : undefined;
      if (old && !actor.isGm && old.author.toLowerCase() !== actor.name.toLowerCase()) throw new ActionError('Solo quien lo creó o el DM puede cambiarlo');
      if (!old && list.length >= 300) throw new ActionError('Hay demasiadas entradas de ese tipo');
      const entry = cleanEntry(action.kind, action.entry, old?.id ?? `hb${nanoid(8)}`, old?.author ?? actor.name);
      if (!entry) throw new ActionError('Falta el nombre');
      if (old) list[list.indexOf(old)] = entry;
      else list.push(entry);
      break;
    }
    case 'homebrew/delete': {
      const list = c.homebrew?.[action.kind] as { id: string; author: string }[] | undefined;
      const old = list?.find((x) => x.id === action.id);
      if (!list || !old) throw new ActionError('Ya no existe');
      if (!actor.isGm && old.author.toLowerCase() !== actor.name.toLowerCase()) throw new ActionError('Solo quien lo creó o el DM puede borrarlo');
      list.splice(list.indexOf(old), 1);
      break;
    }
    case 'character/delete': {
      const ch = c.characters.find((x) => x.id === action.id);
      if (!ch) return false;
      if (!actor.isGm && ch.player.toLowerCase() !== actor.name.toLowerCase()) throw new ActionError('No es tu ficha');
      c.characters = c.characters.filter((x) => x.id !== action.id);
      c.tokens = c.tokens.filter((t) => !(t.kind === 'pc' && t.refId === action.id));
      for (const m of c.maps ?? []) m.tokens = m.tokens.filter((t) => !(t.kind === 'pc' && t.refId === action.id));
      break;
    }

    case 'character/fav': {
      const ch = c.characters.find((x) => x.id === action.characterId);
      if (!ch) throw new ActionError('Personaje no encontrado');
      if (!actor.isGm && (ch.player === '' || ch.player.toLowerCase() !== actor.name.toLowerCase())) throw new ActionError('No es tu personaje');
      const key = cleanFavs([action.key])[0];
      if (!key) throw new ActionError('Eso no se puede marcar como favorito');
      const rest = (ch.favs ?? []).filter((k) => k !== key);
      if (action.on && rest.length >= MAX_FAVS) throw new ActionError(`Caben hasta ${MAX_FAVS} favoritos`);
      ch.favs = action.on ? [...rest, key] : rest;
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
        if (action.x !== undefined) {
          // Arrastrar la hoja no sirve para saltarse el movimiento del turno
          if (existing.onMap && !actor.isGm && limited(c, existing)) throw new ActionError(`${ch.name} ya está en la mesa: mueve su ficha en el mapa`);
          placeAt(c, existing, action);
          if (existing.turn) delete existing.turn.undo;
        }
        existing.onMap = true;
        if (action.inCombat !== undefined) existing.inCombat = action.inCombat;
        break;
      }
      const t = baseToken(c, {
        name: ch.name, kind: 'pc', refId: ch.id, owner: ch.player, color: ch.color, imageUrl: ch.imageUrl,
        hp: ch.hp, maxHp: ch.maxHp, tempHp: ch.tempHp, ac: ch.ac, initMod: abilityMod(ch.abilities.dex),
        inCombat: action.inCombat ?? true,
      });
      placeAt(c, t, action);
      c.tokens.push(t);
      break;
    }
    case 'token/addMonster': {
      requireGm(actor);
      const at = action.x !== undefined && action.y !== undefined ? { x: action.x, y: action.y } : undefined;
      addMonster(c, action.monsterId, clampInt(action.count ?? 1, 1, 20, 1), rng, { at, exact: true, inCombat: action.inCombat, hidden: action.hidden });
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
      placeAt(c, t, action);
      c.tokens.push(t);
      break;
    }
    case 'scene/apply': {
      requireGm(actor);
      const scene = SCENE_BY_ID.get(action.scene);
      if (!scene) throw new ActionError('Esa escena no existe');
      const terrain = TERRAINS.find((x) => x.id === scene.terrain)!;
      Object.assign(c.map, { cols: scene.cols, rows: scene.rows, background: terrainUrl(terrain.id), bgTile: terrain.tile, revealed: [], tiles: {}, walls: [], traps: [], explored: [] });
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
      const allowedForPlayer: (keyof Token)[] = ['conditions', 'condRounds', 'rotation', 'deathSaves', 'initiative', 'tempHp', 'hp', 'light', 'auto'];
      for (const key of Object.keys(p) as (keyof Token)[]) {
        if (key === 'id' || key === 'refId') continue;
        if (!actor.isGm && !allowedForPlayer.includes(key)) continue;
        // @ts-expect-error asignación dinámica controlada
        t[key] = p[key];
      }
      if (p.maxHp !== undefined) t.maxHp = clampInt(p.maxHp, 1, 9999, t.maxHp);
      if (p.hp !== undefined) t.hp = clampInt(p.hp, 0, t.maxHp, t.hp);
      if (p.light !== undefined) t.light = clampInt(p.light, 0, 120, 0) || undefined;
      if (p.size !== undefined) t.size = clampInt(p.size, 1, 6, 1);
      if (p.rotation !== undefined) t.rotation = ((clampInt(p.rotation, -100, 100, 0) % 4) + 4) % 4;
      if (p.prop !== undefined && !PROP_BY_ID.has(String(p.prop))) delete t.prop;
      if (p.auto !== undefined) {
        const clean = Object.entries(t.auto ?? {}).filter(([k, v]) => k.length < 20 && (v === 'siempre' || v === 'nunca')).slice(0, 12);
        t.auto = clean.length ? Object.fromEntries(clean) : undefined;
      }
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
      const x = clampInt(action.x, 0, c.map.cols - 1);
      const y = clampInt(action.y, 0, c.map.rows - 1);
      if (action.force && actor.isGm) Object.assign(t, { x, y });
      else moveToken(c, t, x, y, turnDeps(c, actor, rng));
      t.onMap = true;
      break;
    }
    case 'token/remove': {
      requireGm(actor);
      removeTokens(c, [action.id]);
      break;
    }
    case 'token/damage': {
      const t = findToken(c, action.id);
      if (!actor.isGm && !canControlToken(t, actor)) throw new ActionError('Solo el DM aplica daño a otros');
      applyDamage(c, t, Math.round(Number(action.amount) || 0), rng, turnDeps(c, actor, rng));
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
        t.initiative = rollInit(c, t, rng);
        lines.push(`${t.name}: ${t.initiative}`);
      }
      if (lines.length) sys(c, `🎲 Iniciativa — ${lines.join(' · ')}`);
      break;
    }
    case 'combat/start': {
      requireGm(actor);
      const order = initiativeOrder(c);
      if (!order.length) throw new ActionError('No hay combatientes');
      for (const t of order) {
        if (t.initiative === null) t.initiative = rollInit(c, t, rng);
      }
      const sorted = initiativeOrder(c);
      battleMusic(c, true);
      c.combat = { active: true, round: 1, turnTokenId: sorted[0].id, log: [], free: c.combat.free, manual: c.combat.manual };
      for (const t of sorted) {
        t.turn = freshTurn();
        // Quien empieza el combate sin nada recupera un poco
        const ch = characterOf(c, t);
        for (const [id, res, n] of [['inspiracion superior', 'inspiracion', 1], ['perfeccion del ser', 'ki', 4]] as const)
          if (ch && hasFeature(c, t, id) && !resourceLeft(ch, res)) {
            ch.resUsed = { ...ch.resUsed, [res]: Math.max(0, (ch.resUsed?.[res] ?? 0) - n) };
            sys(c, `✨ ${t.name} recupera ${n} de ${res === 'ki' ? 'ki' : 'inspiración'}.`);
          }
      }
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
      advanceTurn(c, action.type === 'combat/next' ? 1 : -1, turnDeps(c, { name: 'DM', isGm: true }, rng));
      break;
    }
    case 'combat/end': {
      requireGm(actor);
      const xp = c.tokens.filter((t) => t.inCombat && isFoe(t) && t.hp === 0).reduce((a, t) => a + t.xp, 0);
      const pcs = c.tokens.filter((t) => t.inCombat && t.kind === 'pc').length;
      battleMusic(c, false);
      c.combat = { active: false, round: 0, turnTokenId: null, log: c.combat.log, free: c.combat.free, manual: c.combat.manual };
      for (const t of c.tokens) delete t.turn;
      // Lo que dura minutos se acaba con la pelea; las horas de compañía de un familiar, no
      for (const e of [...(c.effects ?? [])]) if (e.rounds !== undefined && e.rounds <= 100) endEffect(c, e);
      log(c, '🏁 Fin del combate.');
      sys(c, `🏁 Fin del combate.${xp && pcs ? ` ${xp} PX de enemigos derrotados (${Math.floor(xp / pcs)} PX por personaje).` : ''}`);
      for (const t of c.tokens) t.initiative = null;
      break;
    }
    case 'combat/clearDefeated': {
      requireGm(actor);
      removeTokens(c, c.tokens.filter((t) => t.kind === 'monster' && t.hp === 0).map((t) => t.id));
      break;
    }

    case 'combat/free': {
      requireGm(actor);
      if (action.manual !== undefined) c.combat.manual = !!action.manual;
      if (action.free === undefined) break;
      c.combat.free = !!action.free;
      sys(c, action.free ? '🔓 Modo libre: sin límite de acciones ni de movimiento.' : '🔒 Reglas de turno activadas: acción, adicional, reacción y movimiento.');
      break;
    }

    // ---------- Conjuros activos ----------
    case 'effect/use':
    case 'effect/end': {
      const e = c.effects?.find((x) => x.id === action.id);
      if (!e) throw new ActionError('Ese conjuro ya terminó');
      const t = c.tokens.find((x) => x.id === e.caster);
      if (!actor.isGm && !(t && canControlToken(t, actor))) throw new ActionError('No es tu conjuro');
      if (action.type === 'effect/end') endEffect(c, e, t?.hidden ? undefined : (text) => sys(c, text));
      else if (t) useEffect(c, e, t, action, turnDeps(c, actor, rng, action.skin));
      break;
    }

    // ---------- Turno ----------
    case 'turn/act':
    case 'turn/attack':
    case 'turn/spend':
    case 'turn/undoMove': {
      const t = findToken(c, action.tokenId);
      if (!canControlToken(t, actor)) throw new ActionError('No controlas esa ficha');
      if (action.type === 'turn/attack') attack(c, t, action, turnDeps(c, actor, rng, action.skin));
      else if (action.type === 'turn/act') act(c, t, action, turnDeps(c, actor, rng, action.skin));
      else if (action.type === 'turn/undoMove') {
        const u = t.turn?.undo;
        if (!u) throw new ActionError('No hay movimiento que deshacer');
        Object.assign(t, { x: u.x, y: u.y });
        t.turn!.moved = u.moved;
        delete t.turn!.undo;
      } else {
        // Cualquiera marca como gastado lo suyo; devolverlo es cosa del DM
        if (!action.used) requireGm(actor);
        if (!['action', 'bonus', 'reaction'].includes(action.what)) return false;
        t.turn = { ...freshTurn(), ...t.turn, [action.what]: !!action.used };
        if (action.what === 'action') Object.assign(t.turn, { attacks: 0, extraActions: 0, leveledSpell: false });
        if (action.what === 'bonus') Object.assign(t.turn, { bonusAttacks: 0, bonusSpell: false });
      }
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
      if (p.vision !== undefined) c.map.vision = !!p.vision;
      if (p.light !== undefined) c.map.light = p.light === 'oscuridad' || p.light === 'penumbra' ? p.light : 'dia';
      if (p.explored !== undefined) c.map.explored = [];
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
    case 'spell/cast':
    case 'spell/slot':
    case 'feature/use':
    case 'resource/set':
    case 'character/rest': {
      if (action.type === 'spell/cast' && action.tokenId) {
        // Un monstruo que lanza los conjuros de su bloque
        const t = findToken(c, action.tokenId);
        if (!canControlToken(t, actor)) throw new ActionError('No controlas esa ficha');
        const book = casterOf(c, t);
        if (!book) throw new ActionError(`${t.name} no lanza conjuros`);
        castSpell(c, book, action, turnDeps(c, actor, rng, action.skin), { caster: t });
        break;
      }
      const ch = c.characters.find((x) => x.id === action.characterId);
      if (!ch) throw new ActionError('Personaje no encontrado');
      if (!actor.isGm && (ch.player === '' || ch.player.toLowerCase() !== actor.name.toLowerCase())) throw new ActionError('No es tu personaje');
      if (action.type === 'spell/slot') {
        const i = clampInt(action.level, 1, 9) - 1;
        ch.slotsUsed = Array.from({ length: 9 }, (_, j) => ch.slotsUsed?.[j] ?? 0);
        ch.slotsUsed[i] = clampInt(action.used, 0, ch.slots?.[i] ?? 0);
      } else if (action.type === 'feature/use') {
        useFeature(c, ch, action, turnDeps(c, actor, rng, action.skin));
      } else if (action.type === 'resource/set') {
        const r = resourcesOf(ch).find((x) => x.id === action.resource);
        if (!r) throw new ActionError('Ese recurso no existe');
        ch.resUsed = { ...(ch.resUsed ?? {}), [r.id]: clampInt(action.used, 0, r.total) };
      } else if (action.type === 'character/rest') {
        if (c.tokens.some((t) => characterOf(c, t) === ch && limited(c, t))) throw new ActionError('No se puede descansar en medio de un combate');
        if (action.kind === 'corto') {
          shortRest(c, ch, clampInt(action.dice ?? 0, 0, 20, 0), rng);
          break;
        }
        const spent = Math.max(0, (ch.resUsed?.dados ?? 0) - Math.max(1, Math.floor(ch.level / 2)));
        ch.resUsed = spent ? { dados: spent } : {};
        ch.slotsUsed = [];
        ch.hp = ch.maxHp;
        ch.tempHp = 0;
        for (const t of c.tokens.filter((t) => t.kind === 'pc' && t.refId === ch.id)) {
          Object.assign(t, { hp: ch.maxHp, maxHp: ch.maxHp, tempHp: 0, spent: undefined, deathSaves: { success: 0, fail: 0 } });
          t.conditions = t.conditions.filter((x) => x !== 'Inconsciente' && x !== 'Concentración');
        }
        sys(c, `🌙 ${ch.name} termina un descanso largo.`);
      } else {
        castSpell(c, ch, action, turnDeps(c, actor, rng, action.skin));
      }
      break;
    }
    case 'chat/clear': {
      requireGm(actor);
      c.chat = [];
      break;
    }
    default: {
      const known = exploreAction(c, action, turnDeps(c, actor, rng)) || tableAction(c, action, {
        gm: actor.isGm,
        canControl: (t) => canControlToken(t, actor),
        ownsCharacter: (id) => actor.isGm || c.characters.some((x) => x.id === id && x.player !== '' && x.player.toLowerCase() === actor.name.toLowerCase()),
        requireGm: () => requireGm(actor),
        fail: (msg) => {
          throw new ActionError(msg);
        },
        say: (text) => sys(c, text),
        damage: (t, n) => applyDamage(c, t, n, rng),
        addMonster: (id, count, hidden, at) => addMonster(c, id, count, rng, { hidden, at }),
        remove: (ids) => removeTokens(c, ids),
      });
      if (!known) throw new ActionError('Acción desconocida');
    }
  }
  // Concentraciones perdidas, auras que se movieron e invocados que cayeron
  const gone = settle(c, (text) => sys(c, text));
  if (gone.length) {
    removeTokens(c, gone);
    settle(c, (text) => sys(c, text));
  }
  if (c.pending && ![c.tokens, ...(c.maps ?? []).map((m) => m.tokens)].some((list) => list.some((t) => t.id === c.pending!.tokenId))) delete c.pending;
  explore(c);
  c.updatedAt = Date.now();
  return true;
}

/** Añade monstruos con sus PG tirados; en grupo se reparten alrededor del punto. */
function addMonster(c: Campaign, id: string, count: number, rng: Rng, opts: { at?: { x: number; y: number }; exact?: boolean; inCombat?: boolean; hidden?: boolean }) {
  const m = findMonster(c.monsters, id);
  if (!m) throw new ActionError('Monstruo no encontrado');
  // El número más alto ya usado: así no se repite al volver a añadir
  const same = c.tokens.filter((t) => t.refId === m.id);
  const last = same.length ? Math.max(same.length, ...same.map((t) => Number(/ (\d+)$/.exec(t.name)?.[1] ?? 1))) : 0;
  for (let i = 0; i < count; i++) {
    let hp = m.hp;
    try {
      hp = Math.max(1, rollDice(m.hpFormula, rng).total);
    } catch {
      /* usa PG medios */
    }
    const t = baseToken(c, {
      name: count + last > 1 ? `${m.name} ${last + i + 1}` : m.name,
      kind: 'monster', refId: m.id, hp, maxHp: hp, ac: m.ac, initMod: abilityMod(m.abilities.dex),
      size: SIZE_CELLS[m.size] ?? 1, color: '#e86a6a', xp: m.xp,
      inCombat: opts.inCombat ?? true, hidden: !!opts.hidden,
    });
    if (opts.at) placeAt(c, t, opts.exact && count === 1 ? opts.at : freeNear(c, opts.at, t.size));
    else Object.assign(t, freeNear(c, { x: t.x, y: t.y }, t.size));
    // Los refuerzos que llegan a media pelea ya entran con iniciativa
    if (c.combat.active && t.inCombat) t.initiative = rollDice(`1d20${formatMod(t.initMod)}`, rng).total;
    c.tokens.push(t);
  }
}

function removeTokens(c: Campaign, ids: string[]) {
  const gone = new Set(ids);
  for (let n = 0; n < c.tokens.length && c.combat.turnTokenId && gone.has(c.combat.turnTokenId); n++) advanceTurn(c, 1, undefined, gone);
  c.tokens = c.tokens.filter((t) => !gone.has(t.id));
  if (c.combat.turnTokenId && gone.has(c.combat.turnTokenId)) c.combat.turnTokenId = null;
}

/** ¿Lo que haga este usuario cambia los PG y estados de esa ficha? Los jugadores también, salvo que el DM lo lleve a mano. */
const affects = (c: Campaign, t: Token, actor: Actor) => canControlToken(t, actor) || (!c.combat.manual && !t.hidden);

function turnDeps(c: Campaign, actor: Actor, rng: Rng, skin?: string): TurnDeps {
  const d: TurnDeps = {
    rng,
    gm: actor.isGm,
    ask: (q) => askReaction(c, q),
    as: (t) => (t.owner === '' ? (actor.isGm ? d : turnDeps(c, { name: 'DM', isGm: true }, rng)) : t.owner.toLowerCase() === actor.name.toLowerCase() ? d : turnDeps(c, { name: t.owner, isGm: false }, rng)),
    spawn: (id, n, at, by, calm) => {
      const before = new Set(c.tokens.map((t) => t.id));
      addMonster(c, id, n, rng, { at, inCombat: by.inCombat, hidden: by.hidden });
      const made = c.tokens.filter((t) => !before.has(t.id));
      // El grupo comparte iniciativa y obedece a quien lo llamó
      for (const t of made) Object.assign(t, { owner: by.owner, color: by.color, xp: 0, ally: !isFoe(by) || undefined, summon: { by: by.id, ...(calm && { calm }) }, initiative: c.combat.active && t.inCombat ? made[0].initiative : null });
      return made;
    },
    canControl: (t) => affects(c, t, actor),
    walls: !actor.isGm,
    canSee: (t) => !t.hidden || canControlToken(t, actor),
    roll: (expression, label, whisper, applied) => {
      const r = doRoll(c, actor, expression, rng, label, whisper, skin);
      if (applied) c.chat[c.chat.length - 1].applied = true;
      return r;
    },
    say: (msg, whisper) => pushChat(c, { author: 'Mesa', isGm: true, system: true, ...msg, ...(whisper ? { whisper, to: actor.name } : {}) }),
    damage: (t, amount) => applyDamage(c, t, amount, rng, d),
    fail: (msg) => {
      throw new ActionError(msg);
    },
  };
  return d;
}

/** Descanso corto: dados de golpe, recursos que vuelven y espacios de pacto. */
function shortRest(c: Campaign, ch: Campaign['characters'][number], dice: number, rng: Rng) {
  const used = ch.resUsed?.dados ?? 0;
  const n = Math.min(dice, Math.max(0, ch.level - used));
  const next: Record<string, number> = { ...(ch.resUsed ?? {}) };
  for (const r of resourcesOf(ch)) if (r.rest === 'corto' || (r.id === 'inspiracion' && levelIn(ch, 'bardo') >= 5)) delete next[r.id];
  const classes = classLevels(ch);
  if (classes.length && classes.every((x) => x.name === 'brujo')) ch.slotsUsed = [];
  let healed = 0;
  if (n) {
    next.dados = used + n;
    const die = CLASS_BY_ID.get(classes[0]?.name ?? '')?.hitDie ?? 8;
    healed = Math.max(0, rollDice(`${n}d${die}${formatMod(n * abilityMod(ch.abilities.con))}`, rng).total);
    const t = c.tokens.find((x) => x.kind === 'pc' && x.refId === ch.id);
    if (t) applyDamage(c, t, -healed, rng);
    else ch.hp = Math.min(ch.maxHp, ch.hp + healed);
  }
  ch.resUsed = next;
  sys(c, `☕ ${ch.name} termina un descanso corto${n ? `: gasta ${n} ${n === 1 ? 'dado' : 'dados'} de golpe y recupera ${healed} PG` : ''}.`);
}

/** Quita terreno pintado y niebla revelada fuera de los límites del mapa. */
function pruneOutside(c: Campaign) {
  const inside = (k: string) => {
    const [x, y] = k.split(',').map(Number);
    return x < c.map.cols && y < c.map.rows;
  };
  if (c.map.tiles) c.map.tiles = Object.fromEntries(Object.entries(c.map.tiles).filter(([k]) => inside(k)));
  c.map.revealed = c.map.revealed.filter(inside);
  if (c.map.explored) c.map.explored = c.map.explored.filter(inside);
  if (c.map.walls) c.map.walls = c.map.walls.filter((w) => Math.max(w.x1, w.x2) <= c.map.cols && Math.max(w.y1, w.y2) <= c.map.rows);
  if (c.map.traps) c.map.traps = c.map.traps.filter((x) => x.x + x.size <= c.map.cols && x.y + x.size <= c.map.rows);
}

function advanceTurn(c: Campaign, dir: 1 | -1, d?: TurnDeps, gone?: Set<string>) {
  const last = c.tokens.find((t) => t.id === c.combat.turnTokenId);
  if (dir === 1 && d && last) endTurn(c, last, d);
  const order = initiativeOrder(c);
  if (!order.length) {
    c.combat.turnTokenId = null;
    return;
  }
  let idx = order.findIndex((t) => t.id === c.combat.turnTokenId);
  const fresh = idx < 0;
  if (fresh) idx = 0;
  // Los monstruos y PNJ caídos no tienen turno (los personajes sí: tiran salvaciones de muerte)
  const defeated = (t: Token) => gone?.has(t.id) || (t.kind !== 'pc' && t.maxHp > 0 && t.hp <= 0);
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
    t.turn = freshTurn();
    tickConditions(c, t);
    if (d) startTurn(c, t, d);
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

/** Notas sueltas de campañas antiguas, unidas en el diario único. */
export function journalFromNotes(notes: { title?: string; body?: string; shared?: boolean }[]): Journal {
  const text = notes
    .slice()
    .reverse()
    .map((n) => `## ${n.title ?? 'Sin título'}\n\n${n.body ?? ''}`.trim())
    .join('\n\n');
  return { text, shared: notes.some((n) => n.shared), updatedAt: Date.now() };
}
export function ensureJournal(c: Campaign) {
  const old = c as Campaign & { notes?: Parameters<typeof journalFromNotes>[0] };
  c.journal ??= journalFromNotes(old.notes ?? []);
  delete old.notes;
}

/** 0 = caído, 1 = crítico (≤25 %), 2 = malherido (≤50 %), 3 = herido, 4 = ileso. */
export function healthBucket(t: Pick<Token, 'hp' | 'maxHp'>): number {
  if (t.hp <= 0) return 0;
  const r = t.hp / Math.max(1, t.maxHp);
  return r <= 0.25 ? 1 : r <= 0.5 ? 2 : r < 1 ? 3 : 4;
}

/** Vista filtrada para un cliente: los jugadores no ven fichas ocultas, susurros ajenos ni notas privadas. */
export function viewFor(c: Campaign, actor: Actor, online: Actor[]): CampaignView {
  applyHomebrew(c.homebrew);
  ensureJournal(c);
  return actor.isGm ? buildView(c, actor, online) : onPartyMap(c, () => buildView(c, actor, online));
}

function buildView(c: Campaign, actor: Actor, online: Actor[]): CampaignView {
  const me = actor.name.toLowerCase();
  const pcs = c.tokens.filter((t) => t.kind === 'pc' && t.onMap);
  // Cada jugador ve lo que ven sus personajes; quien no tiene ninguno en la mesa, lo que ve el grupo
  const mine = pcs.filter((t) => t.owner !== '' && t.owner.toLowerCase() === me);
  const seen = c.map.vision ? visibleCells(c, !actor.isGm && mine.length ? mine : pcs) : null;
  const base: CampaignView = {
    ...c,
    maps: undefined,
    pending: undefined,
    ask: askFor(c.pending, actor),
    seen: seen ? [...seen] : undefined,
    dim: seen ? dimCells(c, seen) : undefined,
    me: { name: actor.name, isGm: actor.isGm },
    online: online.map((o) => ({ name: o.name, isGm: o.isGm })),
  };
  if (actor.isGm) {
    const info = (id: string, name: string, map: Campaign['map'], tokens: Token[]) => ({
      id, name, active: id === (c.mapId ?? ''), creatures: tokens.filter((t) => !t.prop).length, size: `${map.cols}×${map.rows}`,
    });
    base.mapList = [info(c.mapId ?? '', c.mapName ?? 'Mapa 1', c.map, c.tokens), ...(c.maps ?? []).map((m) => info(m.id, m.name, m.map, m.tokens))].sort((a, b) => a.name.localeCompare(b.name));
    return base;
  }
  const explored = new Set(c.map.explored ?? []);
  const unseen = (t: Token) => t.hidden || (!!seen && t.kind !== 'pc' && t.owner.toLowerCase() !== me && !inCells(t, seen) && !(t.prop && inCells(t, explored)));
  const hiddenIds = new Set(c.tokens.filter(unseen).map((t) => t.id));
  const playing = new Set(c.ambience?.tracks.map((t) => t.id));
  return {
    ...base,
    partyMapId: undefined,
    encounters: undefined,
    loot: c.loot?.shown ? c.loot : undefined,
    sounds: c.sounds?.filter((s) => playing.has(s.id)),
    // Una puerta secreta es una pared más
    map: {
      ...c.map,
      walls: c.map.walls?.map((w) => (w.secret ? { ...w, door: undefined, secret: undefined, open: undefined, locked: undefined, dc: undefined } : w.dc ? { ...w, dc: undefined } : w)),
      traps: c.map.traps?.filter((x) => x.seen).map(publicTrap),
      sound: undefined,
    },
    // Lo que lanzó alguien oculto no se anuncia, salvo la zona que queda a la vista
    effects: c.effects?.filter((e) => !e.caster || !hiddenIds.has(e.caster) || !!e.zone).map((e) => (e.caster && hiddenIds.has(e.caster) ? { ...e, by: '', caster: null, dc: 0, atk: 0 } : e)),
    tokens: c.tokens
      .filter((t) => !hiddenIds.has(t.id))
      .map((t) =>
        (t.kind === 'monster' && !t.ally) || (t.kind === 'npc' && t.owner === '')
          ? { ...t, spent: undefined, auto: undefined, hp: healthBucket(t), maxHp: -1, ac: -1, tempHp: 0 } // los jugadores solo ven el estado general del enemigo
          : t,
      ),
    combat: {
      ...c.combat,
      turnTokenId: c.combat.turnTokenId && hiddenIds.has(c.combat.turnTokenId) ? null : c.combat.turnTokenId,
    },
    journal: c.journal?.shared ? c.journal : { text: '', shared: false, updatedAt: c.journal?.updatedAt ?? 0 },
    chat: c.chat.filter((m) => !m.whisper || m.author.toLowerCase() === me || m.to?.toLowerCase() === me),
    monsters: [],
  };
}

export { rollDice };
