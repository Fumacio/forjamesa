// Lee una ficha de Nivel20 copiada y pegada (Ctrl+A, Ctrl+C) a partir de su texto visible.
import type { Ability, Attack, CharFeature, CharSpell, Nivel20Preview } from './types.ts';
import { abilityMod, defaultAbilities, proficiencyBonus, SKILLS } from './rules.ts';
import { CLASS_BY_ID, CLASSES, classLevels, defaultSlots, norm, raceInfo } from './classes.ts';
import { matchFeatures } from './features.ts';
import { SPELLS, type Spell } from './spells.ts';

export const ABIL: Record<string, Ability> = { fue: 'str', des: 'dex', con: 'con', int: 'int', sab: 'wis', car: 'cha' };
const ABIL_NAME: Record<string, Ability> = { fuerza: 'str', destreza: 'dex', constitucion: 'con', inteligencia: 'int', sabiduria: 'wis', carisma: 'cha' };

export const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n).replace(/\s+\S*$/, '')}…` : s);

const key = (name: string) => norm(name).replace(/[^a-z0-9]/g, '');
const byName = new Map(SPELLS.map((s) => [key(s.name), s]));
export const spellByName = (name: string) => byName.get(key(name));

const COLORS: [RegExp, string][] = [
  [/fuego/, '#ff7a2a'], [/frio/, '#9fe4ff'], [/relampago|trueno/, '#8fc4ff'], [/acido|veneno/, '#a8d83a'], [/necrotico/, '#8a5a9a'], [/radiante/, '#ffe890'], [/psiquico/, '#d77bff'], [/fuerza/, '#b79bff'],
];

const ACCENT: Record<string, string> = { frio: 'frío', relampago: 'relámpago', acido: 'ácido', necrotico: 'necrótico', psiquico: 'psíquico' };

/** Reglas aproximadas de un conjuro que no está en la biblioteca, deducidas de su descripción. */
export function guessSpell(id: string, name: string, level: number, time: string, duration: string, range: string, text: string): Spell {
  const t = norm(text);
  const feet = Number(/(\d+(?:[.,]\d+)?)\s*(?:pies|ft)/i.exec(range)?.[1]?.replace(',', '.') ?? 0);
  const save = ABIL_NAME[/salvacion (?:de|por|con) (fuerza|destreza|constitucion|inteligencia|sabiduria|carisma)/.exec(t)?.[1] ?? ''];
  const attack = /ataque (?:de|con) conjuro/.test(t);
  const dmg = /(\d{1,2}d\d{1,2})[^.]{0,40}?dano (?:de |por )?(\w+)|(\d{1,2}d\d{1,2}) (?:puntos )?de dano (?:de |por )?(\w+)/.exec(t);
  const heal = !dmg && /(recupera|cura)[^.]{0,40}?(\d{1,2}d\d{1,2})/.exec(t);
  const radius = Number(/(\d+) pies de radio|radio de (\d+) pies/.exec(t)?.slice(1).find(Boolean) ?? 0);
  const raw = dmg?.[2] ?? dmg?.[4] ?? '';
  const type = ACCENT[raw] ?? raw;
  const self = !save && !attack && (/personal/i.test(range) || (radius > 0 && !dmg && !heal));
  return {
    id, name, level, range: /toque/i.test(range) ? 5 : feet,
    time: /adicional/i.test(time) ? 'Adicional' : /reacci/i.test(time) ? 'Reacción' : /acci/i.test(time) ? 'Acción' : '1 minuto',
    text: cut(text, 500),
    target: self ? 'self' : radius || /cada criatura|todas las criaturas|criaturas a tu eleccion/.test(t) ? 'many' : 'one',
    attack: attack || undefined, save, onSave: save ? (/mitad/.test(t) ? 'mitad' : 'nada') : undefined,
    damage: dmg?.[1] ?? dmg?.[3] ?? (heal ? heal[2] : undefined), damageType: type || undefined, heal: !!heal || undefined,
    up: level && (dmg || heal) ? Number(/aumenta[^.]{0,30}?(\d)d\d/.exec(t)?.[1] ?? 0) || undefined : undefined,
    concentration: /concentraci/i.test(duration) || undefined, radius: radius || undefined,
    fx: attack ? 'proyectil' : save ? 'onda' : 'aura', color: COLORS.find(([re]) => re.test(raw))?.[1] ?? '#c9b48a',
  };
}

/** Dirección de la ficha y su retrato, si vienen en lo copiado. */
export function sheetLink(html: string): string | undefined {
  const m = /\/games\/dnd-5\/characters\/(\d{1,12}(?:-[\w-]{0,80})?)/.exec(html);
  return m ? `https://nivel20.com/games/dnd-5/characters/${m[1]}` : undefined;
}
export const sheetPortrait = (html: string) => /https:\/\/nivel20\.com\/images\/\d+\/[\w.-]+\.(?:png|jpe?g|webp|gif)(?:\?\d+)?/i.exec(html)?.[0] ?? '';

/** Avisos sobre los ataques: si faltan, o si el bonificador no cuadra con las características. */
export function attackWarnings(attacks: Attack[], abilities: Record<Ability, number>, pb: number): string[] {
  if (!attacks.length) return ['La ficha no tiene ataques cargados: el golpe desarmado se agrega solo y puedes sumar armas después.'];
  const best = pb + Math.max(abilityMod(abilities.str), abilityMod(abilities.dex));
  const low = attacks.filter((a) => a.toHit <= best - 3);
  return low.length ? [`Bonificador bajo en ${low.map((a) => `${a.name} (${a.toHit >= 0 ? '+' : ''}${a.toHit})`).join(', ')}: con tus características suele ser +${best}. Si no es a propósito, corrígelo en «Vida y combate».`] : [];
}

/** Pestañas de la ficha que se pueden pegar. */
export type SheetPart = 'info' | 'magic' | 'feats';

const linesOf = (text: string) => text.replace(/[\u2212\u2013]/g, '-').split(/\r?\n/);
const clean = (l: string) => l.replace(/[\u00a0\s]+/g, ' ').trim();
const full = (text: string) => linesOf(text).map(clean).filter(Boolean);
const int = (s: string | undefined) => (/^[+-]?\d+$/.test(s ?? '') ? Number(s) : null);

/** Qué pestaña se pegó, o null si no es una ficha. */
export function sheetPart(text: string): SheetPart | null {
  const t = full(text).map(norm);
  if (!header(text)) return null;
  if (t.includes('caracteristicas') && t.some((l) => l.startsWith('tiradas de salvacion'))) return 'info';
  if (t.some((l) => l === 'listado de conjuros' || l.startsWith('espacios de conjuro'))) return 'magic';
  if (t.filter((l) => l === 'rasgos').length > 1) return 'feats';
  return null;
}

/** Nombre, raza y clases del encabezado: «Vera» / «Alto elfo Mago 5». */
export function header(text: string): { name: string; race: string; classes: { name: string; level: number }[] } | null {
  const t = full(text);
  const at = t.findIndex((l) => /(^|\|\s*)nivel \d+$/i.test(l));
  if (at < 1) return null;
  for (let i = at - 1; i >= Math.max(0, at - 3); i--) {
    const plain = norm(t[i]);
    const found = CLASSES.flatMap((c) => {
      const m = new RegExp(`(^|[^a-z])${norm(c.name)} (\\d+)`).exec(plain);
      return m ? [{ name: c.name, level: Number(m[2]), pos: m.index + m[1].length }] : [];
    }).sort((a, b) => a.pos - b.pos);
    const other = found.length ? null : /^(.*?)\s*(\S+) (\d+)$/.exec(t[i]);
    if (!found.length && !other) continue;
    const classes = found.length ? found.map(({ name, level }) => ({ name, level })) : [{ name: other![2], level: Number(other![3]) }];
    const before = found.length ? t[i].normalize('NFC').slice(0, found[0].pos).trim() : other![1];
    const name = before ? t[i - 1] : t[i - 2];
    return name ? { name: cut(name, 60), race: before || t[i - 1], classes } : null;
  }
  return null;
}

function readSpells(text: string): CharSpell[] {
  const t = full(text);
  const level = (l: string | undefined) => (/^truco$/i.test(l ?? '') ? 0 : Number(/^n(?:v|ivel)\.? ?(\d)$/i.exec(l ?? '')?.[1] ?? NaN));
  const heads = t.map((_, i) => i).filter((i) => i > 0 && level(t[i]) >= 0 && /[a-záéíóú]/.test(t[i - 1]) && t[i - 1].length < 70 && int(t[i - 1]) === null);
  const out: CharSpell[] = [];
  heads.forEach((h, n) => {
    const name = t[h - 1];
    const end = (heads[n + 1] ?? t.length + 1) - 1;
    const block = t.slice(h + 1, end);
    const always = block.some((l) => /^[^.]{2,60}: conjuros de /i.test(l)) || undefined;
    const known = spellByName(name);
    if (known) return out.push({ id: known.id, always });
    const body = block.find((l) => l.length > 60) ?? '';
    const cols = block.slice(0, block.indexOf(body) < 0 ? 5 : block.indexOf(body));
    const at = cols.findIndex((l) => /acci[oó]n|minuto|hora/i.test(l));
    const range = cols.find((l, i) => i !== at && /\d ?(pies|ft|m)\b|toque|personal/i.test(l)) ?? (/\btoca(s|da|do)?\b/i.test(body) ? 'Toque' : '60 pies');
    const id = `n20-${norm(name).replace(/[^a-z0-9]+/g, '-')}`;
    out.push({ id, always, data: guessSpell(id, name, level(t[h]), cols[at] ?? '', cols.slice(at + 1).join(' '), range, body) });
  });
  return out;
}

function readFeatures(text: string, race: string): { features: CharFeature[]; subclass?: string } {
  const raw = linesOf(text);
  const start = raw.map((l) => norm(clean(l))).lastIndexOf('rasgos');
  const footer = raw.findIndex((l, i) => i > start && /^(ver más|aviso legal)$/i.test(clean(l)));
  const t = raw.slice(start + 1, footer < 0 ? undefined : footer);
  const features: CharFeature[] = [];
  let source = raceInfo(race)?.name ?? race;
  let subclass: string | undefined;
  const isClass = (l: string) => CLASSES.find((c) => new RegExp(`^${norm(c.name)} nivel \\d+$`).test(norm(l)));
  for (let i = 0; i < t.length; i++) {
    const name = clean(t[i]);
    const tag = norm(clean(t[i + 1] ?? '')) === 'infusiones';
    const text = clean(t[i + (tag ? 2 : 1)] ?? '');
    if (!name || name.length > 70 || norm(name) === 'infusiones' || /[.;]$|^[+\d]|\/\//.test(name)) continue;
    const cls = isClass(name);
    if (cls || norm(name) === 'dotes') {
      source = cls?.name ?? 'Dote';
      continue;
    }
    if (norm(name) === norm(race)) continue;
    if (text.length < 45) continue;
    // Un apartado (la subclase) lleva su descripción y después una línea en blanco; un rasgo, no
    if (!tag && source !== 'Dote' && features.length && /^\s/.test(t[i]) && !clean(t[i + 2] ?? '')) {
      source = name;
      subclass ??= name;
      continue;
    }
    const from = tag ? 'Infusión' : source;
    if (features.some((f) => norm(f.name) === norm(name) && f.source === from)) continue;
    features.push({ name, source: from, ...(matchFeatures(name).length ? {} : { text: cut(text, 600) }) });
  }
  return { features, subclass };
}

/** Arma el personaje con las pestañas pegadas. Devuelve null mientras falte «Información». */
export function readPasted(texts: string[]): (Nivel20Preview & { missing: SheetPart[] }) | null {
  const of = (p: SheetPart) => texts.filter((x) => sheetPart(x) === p);
  const info = of('info').at(-1);
  const head = info && header(info);
  if (!info || !head) return null;
  const t = full(info);
  const n = t.map(norm);
  const warnings: string[] = [];
  /** Primer número después de una etiqueta. */
  const after = (label: string, from = 0): number | null => {
    const i = n.findIndex((l, j) => j >= from && l.startsWith(label));
    for (let j = i; i >= 0 && j < i + 4 && j < t.length; j++) {
      const m = /(?:^|\s|\/)([+-]?\d+)$/.exec(t[j]);
      if (m) return Number(m[1]);
    }
    return null;
  };

  const abilities = defaultAbilities();
  const top = n.indexOf('caracteristicas');
  for (const [k, a] of Object.entries(ABIL)) {
    const i = n.findIndex((l, j) => j > top && l === k);
    const pair = [int(t[i + 1]), int(t[i + 2])].filter((x): x is number => x !== null);
    // Cada característica muestra valor y modificador, en el orden que elija el jugador
    const score = pair.length === 2 ? (abilityMod(pair[1]) === pair[0] ? pair[1] : pair[0]) : pair[0];
    if (i > 0 && score !== undefined) abilities[a] = Math.max(1, Math.min(30, score));
    else warnings.push(`No se encontró ${k.toUpperCase()}: revísala.`);
  }

  const level = Math.max(1, Math.min(20, head.classes.reduce((x, c) => x + c.level, 0)));
  const className = head.classes.length > 1 ? head.classes.map((c) => `${c.name} ${c.level}`).join(' / ') : head.classes[0].name;
  const pb = proficiencyBonus(level);
  const saveFrom = n.findIndex((l) => l.startsWith('tiradas de salvacion'));
  const skillFrom = n.lastIndexOf('habilidades');
  const extra = (label: string, from: number, a: Ability) => (after(label, from) ?? abilityMod(abilities[a])) - abilityMod(abilities[a]);
  const saveProficiencies = Object.entries(ABIL_NAME).filter(([name, a]) => extra(name, saveFrom, a) >= pb).map(([, a]) => a);
  const skills: Record<string, number> = {};
  for (const s of SKILLS) {
    const e = extra(norm(s.name), Math.max(0, skillFrom), s.ability);
    if (e > 0) skills[s.id] = e >= pb * 2 ? 2 : e >= pb ? 1 : 0.5;
  }

  const a0 = n.lastIndexOf('ataques');
  const attacks: Attack[] = [];
  const rows = t.slice(a0 + 1, skillFrom > a0 ? skillFrom : undefined).join('\n');
  if (a0 > 0)
    for (const m of rows.matchAll(/^(.{1,60}?)\s+([+-]\d+)\s+(\d+(?:d\d+)?(?: ?[+-] ?\d+(?:d\d+)?)*)[ \t]*(.*)$/gim))
      attacks.push({ id: `n20-${attacks.length}`, name: clean(m[1]), toHit: Number(m[2]), damage: m[3].replace(/\s/g, ''), damageType: clean(m[4]) });
  warnings.push(...attackWarnings(attacks, abilities, pb));

  const value = (label: string, what: string, fallback: number) => {
    const v = after(label, top);
    if (v === null) warnings.push(`No se encontró ${what}: revísalo.`);
    return Math.max(0, v ?? fallback);
  };
  const maxHp = Math.max(1, value('puntos', 'los puntos de golpe', 10));

  const magic = of('magic');
  const spells = new Map(magic.flatMap(readSpells).map((s) => [s.id, s]));
  const slots = Array(9).fill(0) as number[];
  let prepared = 0;
  for (const text of magic) {
    const m = full(text);
    for (let i = 1; i < m.length; i++) {
      const lv = Number(/^nivel (\d)$/i.exec(m[i])?.[1] ?? 0);
      if (lv && int(m[i - 1]) !== null) slots[lv - 1] = Math.max(0, Number(m[i - 1]));
      if (norm(m[i]) === 'preparados' && int(m[i - 1]) !== null) prepared = Number(m[i - 1]);
    }
  }
  const feats = of('feats').at(-1);
  const own = feats ? readFeatures(feats, head.race) : null;
  const caster = classLevels({ className, level }).map((c) => CLASS_BY_ID.get(c.name)).find((c) => c?.spellAbility);

  return {
    portrait: '',
    warnings,
    missing: (['magic', 'feats'] as const).filter((p) => !of(p).length && (p !== 'magic' || n.includes('conjuros'))),
    character: {
      name: head.name, race: head.race, className, subclass: own?.subclass, level, abilities, saveProficiencies, skills, attacks,
      ac: value('clase de', 'la clase de armadura', 10), maxHp, hp: maxHp, speed: value('velocidad', 'la velocidad', 30) || 30,
      features: own?.features.length ? own.features : undefined, spells: [...spells.values()], slots: slots.some(Boolean) ? slots : defaultSlots({ className, level }),
      spellAbility: caster?.spellAbility, preparedMax: prepared || undefined,
    },
  };
}
