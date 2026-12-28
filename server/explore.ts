// Lo que se encuentra al explorar: trampas, cerraduras, puertas secretas y salas que se destapan.
import { nanoid } from 'nanoid';
import type { Action, Campaign, Token, Trap, Wall } from '../shared/types.ts';
import { formatMod } from '../shared/dice.ts';
import { ABILITY_IDS, abilityMod, proficiencyBonus, skillBonus } from '../shared/rules.ts';
import { classLevels } from '../shared/classes.ts';
import { acOf, characterOf, isFoe, monsterOf } from '../shared/turns.ts';
import { onTrap, roomCells } from '../shared/traps.ts';
import { hitsWall, lightLevel } from '../shared/vision.ts';
import { addCondition, center, harm, hasFeature, immuneTo, saveOrHarm, spend, type TurnDeps } from './combat.ts';

const int = (n: unknown, min: number, max: number, or = min) => (Number.isFinite(Number(n)) ? Math.min(max, Math.max(min, Math.round(Number(n)))) : or);
const text = (s: unknown, n: number) => String(s ?? '').trim().slice(0, n) || undefined;

export function cleanTrap(c: Campaign, x: Partial<Trap>, id: string): Trap {
  const size = int(x.size, 1, 6, 1);
  const save = ABILITY_IDS.find((a) => a === x.save);
  return {
    id, name: text(x.name, 40) ?? 'Trampa', size, x: int(x.x, 0, Math.max(0, c.map.cols - size)), y: int(x.y, 0, Math.max(0, c.map.rows - size)),
    spot: int(x.spot, 0, 40, 15), disarm: int(x.disarm, 0, 40, 15),
    ...(x.burst ? { burst: int(x.burst, 5, 60) } : {}),
    ...(x.atk !== undefined && !save ? { atk: int(x.atk, 0, 20) } : {}),
    ...(save ? { save, dc: int(x.dc, 1, 40, 13), onSave: x.onSave === 'mitad' ? 'mitad' : 'nada' } : {}),
    ...(/^\d{1,2}d\d{1,3}([+-]\d{1,3})?$/.test(x.damage ?? '') ? { damage: x.damage, damageType: text(x.damageType, 20) } : {}),
    ...(text(x.condition, 40) ? { condition: text(x.condition, 40), ...(x.rounds ? { rounds: int(x.rounds, 1, 600) } : {}) } : {}),
    ...(text(x.note, 200) ? { note: text(x.note, 200) } : {}),
    ...(x.again ? { again: true } : {}), ...(x.seen ? { seen: true } : {}), ...(x.spent ? { spent: true } : {}),
  };
}

/** Lo que sabe un jugador de una trampa que ya encontró. */
export const publicTrap = (x: Trap): Trap => ({ id: x.id, name: x.name, x: x.x, y: x.y, size: x.size, spot: 0, disarm: 0, seen: true, ...(x.spent ? { spent: true } : {}) });

const skill = (c: Campaign, t: Token, id: string, ability: 'str' | 'dex' | 'wis') => {
  const ch = characterOf(c, t);
  const m = monsterOf(c, t);
  return ch ? skillBonus(ch, id) : m ? abilityMod(m.abilities[ability]) : 0;
};
/** Destreza con herramientas de ladrón: suma competencia quien las sabe usar. */
const thievery = (c: Campaign, t: Token) => {
  const ch = characterOf(c, t);
  if (!ch) return skill(c, t, '', 'dex');
  const knows = classLevels(ch).some((p) => p.name === 'picaro' || p.name === 'artifice') || /herramientas de ladr/i.test([ch.notes, ...(ch.features ?? []).map((f) => f.name)].join(' '));
  return abilityMod(ch.abilities.dex) + (knows ? proficiencyBonus(ch.level) : 0);
};

const mid = (t: Pick<Token, 'x' | 'y' | 'size'>) => [t.x + t.size / 2, t.y + t.size / 2] as const;
const gap = (c: Campaign, t: Pick<Token, 'x' | 'y' | 'size'>, x: number, y: number, half = 0) =>
  Math.max(0, Math.abs(x - mid(t)[0]) - t.size / 2 - half, Math.abs(y - mid(t)[1]) - t.size / 2 - half) * c.map.feetPerCell;
const trapGap = (c: Campaign, t: Pick<Token, 'x' | 'y' | 'size'>, x: Trap) => gap(c, t, x.x + x.size / 2, x.y + x.size / 2, x.size / 2);
const clear = (c: Campaign, t: Pick<Token, 'x' | 'y' | 'size'>, x: number, y: number) => {
  const [px, py] = mid(t);
  // Se mira hasta un poco antes: la propia puerta secreta no se tapa a sí misma
  return !hitsWall(c.map.walls, px, py, x + (px - x) * 0.05, y + (py - y) * 0.05);
};

/** La luz de una casilla para esa criatura: a oscuras sin visión en la oscuridad no nota nada. */
const eyes = (c: Campaign, t: Token, x: number, y: number) => lightLevel(c, x, y, t);

function reveal(t: Token, found: Trap[], d: TurnDeps) {
  for (const x of found) {
    x.seen = true;
    d.say({ text: `👁 ${t.name} descubre una trampa: ${x.name}.` }, false);
  }
}

/** Recorre el camino: el personaje nota trampas con su Percepción pasiva o las pisa. Devuelve hasta dónde llega. */
export function trapPath(c: Campaign, t: Token, path: { x: number; y: number }[], d: TurnDeps): { path: { x: number; y: number }[]; found: boolean; fire?: () => void } {
  const traps = (c.map.traps ?? []).filter((x) => !x.spent);
  if (!traps.length || t.prop || isFoe(t) || t.conditions.includes('Volando')) return { path, found: false };
  const awake = !['Cegado', 'Inconsciente'].some((x) => t.conditions.includes(x));
  const passive = 10 + skill(c, t, 'percepcion', 'wis') + (hasFeature(c, t, 'observador') ? 5 : 0);
  const spots = [{ x: t.x, y: t.y }, ...path].map((p) => ({ ...p, size: t.size }));
  let found = false;
  for (let i = 0; i < spots.length; i++) {
    // Una trampa ya descubierta se esquiva al pasar: solo salta si se termina encima
    const hit = i > 0 && traps.find((x) => onTrap(x, spots[i]) && !onTrap(x, spots[i - 1]) && (!x.seen || i === path.length));
    if (hit) return { path: path.slice(0, i), found, fire: () => springTrap(c, hit, t, d) };
    if (!awake) continue;
    const near = traps.filter((x) => {
      if (x.seen || trapGap(c, spots[i], x) > 10) return false;
      const [px, py] = [x.x + x.size / 2, x.y + x.size / 2];
      const light = eyes(c, t, Math.floor(px), Math.floor(py));
      return light > 0 && passive - (light === 1 ? 5 : 0) >= x.spot && clear(c, spots[i], px, py);
    });
    if (!near.length) continue;
    reveal(t, near, d);
    found = true;
    if (path.slice(i).some((p) => near.some((x) => onTrap(x, { ...p, size: t.size })))) return { path: path.slice(0, i), found };
  }
  return { path, found };
}

/** La trampa salta: ataque o salvación, daño y estado para quien alcance. */
export function springTrap(c: Campaign, x: Trap, by: Token | null, d: TurnDeps) {
  const dm = d.gm ? d : d.as({ owner: '' } as Token);
  x.seen = true;
  if (!x.again) x.spent = true;
  const box = { x: x.x, y: x.y, size: x.size };
  const targets = c.tokens.filter((t) => t.onMap && !t.prop && t.kind !== 'object' && (t === by || (x.burst ? trapGap(c, t, x) <= x.burst && clear(c, t, x.x + x.size / 2, x.y + x.size / 2) : onTrap(x, t))));
  dm.say(
    {
      text: `⚠️ ${by ? `${by.name} activa una trampa` : 'Salta una trampa'}: ${x.name}.${x.note ? ` ${x.note}` : ''}`,
      ...(x.damage || x.condition ? { fx: { name: x.name, by: 'Trampa', kind: 'onda', type: x.damageType, color: '#d9822b', from: null, to: [center(box)], radius: Math.max(5, x.burst ?? x.size * 2.5), quiet: true } } : {}),
    },
    false,
  );
  if (!targets.length || (!x.damage && !x.condition)) return;
  const dmg = x.damage && x.atk === undefined ? dm.roll(x.damage, `${x.name} — ${x.damageType ?? 'daño'}`, false, true).total : 0;
  for (const t of targets) {
    let failed = true;
    let said = '';
    if (x.atk !== undefined) {
      const r = dm.roll(`1d20${formatMod(x.atk)}`, `${x.name} → ${t.name}`, false);
      failed = r.crit !== 'miss' && (r.crit === 'hit' || r.total >= acOf(c, t));
      if (failed && x.damage) {
        const n = dm.roll(r.crit === 'hit' ? x.damage.replace(/^\d+/, (k) => String(Number(k) * 2)) : x.damage, `${x.name} — ${x.damageType ?? 'daño'}`, false, true).total;
        const h = harm(c, t, n, x.damageType ?? '', dm, { name: x.name });
        said = `${r.crit === 'hit' ? '¡crítico! ' : ''}${h.n} de ${x.damageType ?? 'daño'}${h.note ? ` (${h.note})` : ''}`;
      } else said = failed ? 'lo alcanza' : `falla (${r.total})`;
    } else if (x.save) {
      const r = saveOrHarm(c, t, { ability: x.save, dc: x.dc ?? 13, dmg, type: x.damageType ?? '', onSave: x.onSave, name: x.name, against: x.condition }, dm);
      failed = r.failed;
      said = r.text;
    } else if (dmg) {
      const h = harm(c, t, dmg, x.damageType ?? '', dm, { name: x.name });
      said = `${h.n} de ${x.damageType ?? 'daño'}${h.note ? ` (${h.note})` : ''}`;
    }
    if (failed && x.condition && t.hp > 0 && !immuneTo(c, t, x.condition)) {
      addCondition(t, x.condition, x.rounds);
      said += `${said ? ', ' : ''}${x.condition.toLowerCase()}`;
    }
    dm.say({ text: `${t.name}: ${said || 'sin efecto'}.` }, t.hidden);
  }
}

/** Buscar: Percepción activa contra trampas y puertas secretas a 30 pies. */
export function search(c: Campaign, t: Token, d: TurnDeps, whisper: boolean): string {
  const dim = eyes(c, t, t.x, t.y) < 2;
  const n = d.roll(`${dim ? '2d20kl1' : '1d20'}${formatMod(skill(c, t, 'percepcion', 'wis'))}`, `${t.name}: Percepción${dim ? ' (poca luz)' : ''}`, whisper).total;
  const traps = (c.map.traps ?? []).filter((x) => !x.seen && !x.spent && trapGap(c, t, x) <= 30 && n >= x.spot && clear(c, t, x.x + x.size / 2, x.y + x.size / 2));
  reveal(t, traps, d);
  const doors = (c.map.walls ?? []).filter((w) => w.secret && n >= (w.dc ?? 15) && gap(c, t, (w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2) <= 30 && clear(c, t, (w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2));
  if (doors.length) {
    c.map.walls = c.map.walls!.map((w) => (doors.includes(w) ? { ...w, secret: undefined } : w));
    d.say({ text: `🚪 ${t.name} encuentra ${doors.length > 1 ? `${doors.length} puertas secretas` : 'una puerta secreta'}.` }, false);
  }
  return traps.length || doors.length ? '' : 'no encuentra nada raro';
}

/** Ficha propia que está al lado: primero la del turno. */
const handy = (c: Campaign, d: TurnDeps, far: (t: Token) => number) =>
  c.tokens
    .filter((t) => t.onMap && !t.prop && t.hp > 0 && t.kind !== 'object' && (d.gm ? t.kind === 'pc' : d.canControl(t)) && far(t) <= c.map.feetPerCell)
    .sort((a, b) => Number(b.id === c.combat.turnTokenId) - Number(a.id === c.combat.turnTokenId))[0];

/** Devuelve false si la acción no es de este grupo. */
export function exploreAction(c: Campaign, a: Action, d: TurnDeps): boolean {
  const gm = () => {
    if (!d.gm) d.fail('Solo el DM puede hacer eso');
  };
  const trap = (id: string) => c.map.traps?.find((x) => x.id === id && (d.gm || x.seen)) ?? d.fail('Esa trampa ya no está');
  switch (a.type) {
    case 'traps/add': {
      gm();
      if ((c.map.traps?.length ?? 0) >= 200) return d.fail('Demasiadas trampas en este mapa');
      c.map.traps = [...(c.map.traps ?? []), cleanTrap(c, a.trap, nanoid(6))];
      return true;
    }
    case 'traps/update': {
      gm();
      const old = trap(a.id);
      c.map.traps = c.map.traps!.map((x) => (x === old ? cleanTrap(c, { ...x, ...a.patch }, x.id) : x));
      return true;
    }
    case 'traps/remove': {
      gm();
      c.map.traps = c.map.traps?.filter((x) => x.id !== a.id);
      return true;
    }
    case 'trap/trigger': {
      gm();
      springTrap(c, trap(a.id), null, d);
      return true;
    }
    case 'trap/disarm': {
      const x = trap(a.id);
      if (x.spent) return d.fail('Ya no funciona');
      const t = handy(c, d, (o) => trapGap(c, o, x));
      if (!t) return d.fail('Acerca tu ficha a la trampa para desactivarla');
      spend(c, t, 'accion', d.fail);
      const n = d.roll(`1d20${formatMod(thievery(c, t))}`, `${t.name}: desactivar ${x.name}`, false).total;
      if (n >= x.disarm) {
        x.spent = true;
        d.say({ text: `🔧 ${t.name} desactiva la trampa: ${x.name}.` }, false);
      } else if (n <= x.disarm - 5) {
        d.say({ text: `${t.name} toca donde no debía.` }, false);
        springTrap(c, x, t, d);
      } else d.say({ text: `${t.name} no logra desactivar la trampa, pero no la hace saltar.` }, false);
      return true;
    }
    case 'door/force': {
      const w = c.map.walls?.find((x) => x.id === a.id);
      if (!w?.door || (w.secret && !d.gm)) return d.fail('Ahí no hay ninguna puerta');
      if (!w.locked) return d.fail('No está cerrada con llave');
      const t = handy(c, d, (o) => gap(c, o, (w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2));
      if (!t) return d.fail('Acerca tu ficha a la puerta');
      spend(c, t, 'accion', d.fail);
      const pick = a.how === 'ganzua';
      const n = d.roll(`1d20${formatMod(pick ? thievery(c, t) : skill(c, t, 'atletismo', 'str'))}`, `${t.name}: ${pick ? 'ganzúa' : 'forzar la puerta (Atletismo)'}`, false).total;
      if (n < (w.dc ?? 15)) d.say({ text: `${t.name} no puede con la cerradura${pick ? '' : ', y el golpe se oye en todo el lugar'}.` }, false);
      else {
        c.map.walls = c.map.walls!.map((x): Wall => (x === w ? { ...w, locked: undefined, open: true } : x));
        d.say({ text: pick ? `🗝 ${t.name} abre la cerradura.` : `💥 ${t.name} echa la puerta abajo.` }, false);
      }
      return true;
    }
    case 'fog/room': {
      gm();
      const x = int(a.x, 0, c.map.cols - 1);
      const y = int(a.y, 0, c.map.rows - 1);
      const set = new Set(c.map.revealed);
      for (const k of roomCells(c.map, x, y, (...p) => hitsWall(c.map.walls, ...p))) set.add(k);
      c.map.revealed = [...set];
      return true;
    }
  }
  return false;
}
