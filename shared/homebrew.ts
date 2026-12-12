// Contenido propio de una campaña (homebrew): armas, objetos mágicos, razas, clases, conjuros y rasgos.
// Lo crean el DM y los jugadores en el Taller; las razas y clases se suman a las listas de reglas mientras se juega esa campaña.
import type { Ability, Attack, Character, Item } from "./types.ts";
import type { MiniLook } from "./miniLook.ts";
import { cleanLook } from "./miniLook.ts";
import { abilityMod, proficiencyBonus } from "./rules.ts";
import {
  CLASSES,
  CLASS_BY_ID,
  norm,
  RACES,
  type ClassInfo,
  type RaceInfo,
} from "./classes.ts";
import { cleanSpell, type Spell } from "./spells.ts";

export interface HbTrait {
  name: string;
  text: string;
  level?: number; // en clases: nivel en el que se gana
  uses?: number; // usos por descanso (aparece como recurso en la ficha)
  rest?: "corto" | "largo";
}

export interface HbWeapon {
  id: string;
  author: string;
  name: string;
  damage: string; // dados, p. ej. "1d10" o "2d6"
  damageType: string;
  ability: "str" | "dex" | "finesse" | "spell"; // con qué característica se ataca
  bonus: number; // arma mágica +1, +2…
  range?: number; // pies; sin valor = cuerpo a cuerpo
  longRange?: number;
  weight: number;
  props?: string; // propiedades y efectos especiales
  style?: NonNullable<MiniLook["weapon"]>; // cómo se ve en la mini
  color?: string;
  glow?: boolean;
}

export const RARITIES = [
  "común",
  "poco común",
  "rara",
  "muy rara",
  "legendaria",
  "artefacto",
] as const;
export interface HbItem {
  id: string;
  author: string;
  name: string;
  rarity: (typeof RARITIES)[number];
  attune?: boolean;
  charges?: number;
  weight: number;
  text: string;
}

export interface HbRace {
  id: string;
  author: string;
  name: string;
  speed: number;
  darkvision?: number;
  small?: boolean;
  bonus: string; // mejoras de característica, en texto
  traits: HbTrait[];
  body: string; // raza de la lista cuyo cuerpo usa la mini
  look?: MiniLook; // colores y rasgos de la mini por defecto
}

export interface HbClass {
  id: string;
  author: string;
  name: string;
  hitDie: number;
  saves: [Ability, Ability];
  spellAbility?: Ability;
  caster?: ClassInfo["caster"];
  prepares?: boolean;
  outfit: string; // clase de la lista cuya ropa lleva la mini
  features: HbTrait[];
}

export interface HbFeature extends HbTrait {
  id: string;
  author: string;
  source: string; // «Dote», «Don divino»…
}

export type HbSpell = Spell & { author: string };

export interface Homebrew {
  weapons: HbWeapon[];
  items: HbItem[];
  races: HbRace[];
  classes: HbClass[];
  spells: HbSpell[];
  features: HbFeature[];
}
export type HbKind = keyof Homebrew;
export const HB_KINDS: HbKind[] = [
  "weapons",
  "items",
  "races",
  "classes",
  "spells",
  "features",
];
export const emptyHomebrew = (): Homebrew => ({
  weapons: [],
  items: [],
  races: [],
  classes: [],
  spells: [],
  features: [],
});

// ---------- Validación (lo que llega del cliente) ----------

const ABIL: Ability[] = ["str", "dex", "con", "int", "wis", "cha"];
const DICE = /^\d{1,2}d\d{1,3}(\s*[+-]\s*\d{1,3})?$/i;
const COLOR = /^#[0-9a-f]{6}$/i;
const str = (v: unknown, max: number, d = "") =>
  typeof v === "string" ? v.trim().slice(0, max) : d;
const int = (v: unknown, lo: number, hi: number, d = 0) =>
  Number.isFinite(Number(v)) && v !== "" && v !== null
    ? Math.min(hi, Math.max(lo, Math.round(Number(v))))
    : d;
const pick = <T>(v: unknown, all: readonly T[]) => all.find((x) => x === v);
const opt = <T>(v: T) => (v ? v : undefined);

function cleanTraits(v: unknown, withLevel: boolean): HbTrait[] {
  return (Array.isArray(v) ? v : [])
    .slice(0, 60)
    .map((t: Partial<HbTrait>) => ({
      name: str(t?.name, 80),
      text: str(t?.text, 800),
      level: withLevel ? int(t?.level, 1, 20, 1) : undefined,
      uses: opt(int(t?.uses, 0, 20)),
      rest: t?.uses
        ? (pick(t.rest, ["corto", "largo"] as const) ?? "largo")
        : undefined,
    }))
    .filter((t) => t.name);
}

/** Entrada de homebrew lista para guardar, o null si no sirve. */
export function cleanEntry(
  kind: HbKind,
  raw: unknown,
  id: string,
  author: string,
): Homebrew[HbKind][number] | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const name = str(r.name, 80);
  if (!name) return null;
  const base = { id, author: author.slice(0, 40), name };
  switch (kind) {
    case "weapons": {
      const range = int(r.range, 0, 1000);
      return {
        ...base,
        damage: DICE.test(str(r.damage, 20))
          ? str(r.damage, 20).replace(/\s/g, "")
          : "1d6",
        damageType: str(r.damageType, 30, "contundente") || "contundente",
        ability:
          pick(r.ability, ["str", "dex", "finesse", "spell"] as const) ?? "str",
        bonus: int(r.bonus, -5, 10),
        range: opt(range),
        longRange: range ? opt(int(r.longRange, 0, 2000)) : undefined,
        weight: int(r.weight, 0, 500),
        props: opt(str(r.props, 400)),
        style: pick(r.style, [
          "pistola",
          "pistolas",
          "arco",
          "baston",
          "daga",
          "dagas",
          "hacha",
          "martillo",
        ] as const),
        color: COLOR.test(str(r.color, 7)) ? str(r.color, 7) : undefined,
        glow: r.glow === true || undefined,
      } satisfies HbWeapon;
    }
    case "items":
      return {
        ...base,
        rarity: pick(r.rarity, RARITIES) ?? "poco común",
        attune: r.attune === true || undefined,
        charges: opt(int(r.charges, 0, 100)),
        weight: int(r.weight, 0, 500),
        text: str(r.text, 1200),
      } satisfies HbItem;
    case "races":
      return {
        ...base,
        speed: int(r.speed, 0, 120, 30),
        darkvision: opt(int(r.darkvision, 0, 300)),
        small: r.small === true || undefined,
        bonus: str(r.bonus, 80),
        traits: cleanTraits(r.traits, false),
        body: RACES.some((x) => x.id === r.body && !x.hb)
          ? (r.body as string)
          : "humano",
        look: cleanLook(r.look),
      } satisfies HbRace;
    case "classes": {
      const saves = (Array.isArray(r.saves) ? r.saves : []).filter(
        (a): a is Ability => ABIL.includes(a as Ability),
      );
      return {
        ...base,
        hitDie: pick(Number(r.hitDie), [6, 8, 10, 12] as const) ?? 8,
        saves: [
          saves[0] ?? "str",
          saves[1] && saves[1] !== saves[0]
            ? saves[1]
            : saves[0] === "con"
              ? "wis"
              : "con",
        ],
        spellAbility: pick(r.spellAbility, ABIL),
        caster: r.spellAbility
          ? pick(r.caster, ["completo", "medio", "artifice", "pacto"] as const)
          : undefined,
        prepares: (!!r.spellAbility && r.prepares === true) || undefined,
        outfit: CLASSES.some((x) => x.id === r.outfit && !x.hb)
          ? (r.outfit as string)
          : "",
        features: cleanTraits(r.features, true),
      } satisfies HbClass;
    }
    case "spells": {
      const s = cleanSpell({ ...r, id });
      return s ? ({ ...s, author: base.author } satisfies HbSpell) : null;
    }
    case "features":
      return {
        ...base,
        source: str(r.source, 40, "Dote") || "Dote",
        ...cleanTraits([r], false)[0],
        name,
      } satisfies HbFeature;
  }
}

export function cleanHomebrew(raw: unknown): Homebrew | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown[]>;
  const out = emptyHomebrew();
  for (const k of HB_KINDS)
    for (const e of Array.isArray(r[k]) ? r[k].slice(0, 300) : []) {
      const x = e as { id?: string; author?: string };
      const c = cleanEntry(
        k,
        e,
        str(x?.id, 40) || Math.random().toString(36).slice(2, 10),
        str(x?.author, 40),
      );
      if (c) (out[k] as unknown[]).push(c);
    }
  return out;
}

// ---------- Reglas: razas y clases propias se suman a las listas ----------

const hbId = (name: string) =>
  norm(name)
    .replace(/[^a-z0-9 ]/g, "")
    .trim();

/**
 * Pone las razas y clases de esta campaña en RACES, CLASSES y CLASS_BY_ID (van primero, para que ganen al buscar por nombre).
 * En el servidor se llama antes de cada acción, porque convive más de una campaña.
 */
export function applyHomebrew(h?: Homebrew) {
  for (let i = RACES.length - 1; i >= 0; i--)
    if (RACES[i].hb) RACES.splice(i, 1);
  for (let i = CLASSES.length - 1; i >= 0; i--)
    if (CLASSES[i].hb) CLASS_BY_ID.delete(CLASSES.splice(i, 1)[0].id);
  if (!h) return;
  RACES.unshift(
    ...h.races.map((r): RaceInfo => ({
      id: `hb-${hbId(r.name)}`,
      name: r.name,
      speed: r.speed,
      size: r.small ? "Pequeño" : undefined,
      bonus: r.bonus || "Homebrew",
      traits: [
        ...(r.darkvision
          ? [
              [
                "Visión en la oscuridad",
                `Ves en la oscuridad hasta ${r.darkvision} pies.`,
              ] as [string, string],
            ]
          : []),
        ...r.traits.map((t) => [t.name, t.text] as [string, string]),
      ],
      hb: true,
      body: r.body,
      look: r.look,
      darkvision: r.darkvision,
      hbTraits: r.traits,
    })),
  );
  const classes = h.classes.map((c): ClassInfo => ({
    id: hbId(c.name),
    name: c.name,
    hitDie: c.hitDie,
    saves: c.saves,
    spellAbility: c.spellAbility,
    caster: c.caster,
    prepares: c.prepares,
    hb: true,
    outfit: c.outfit,
    features: c.features,
  }));
  CLASSES.unshift(...classes.filter((c) => c.id));
  for (const c of classes) if (c.id) CLASS_BY_ID.set(c.id, c);
}

// ---------- Del Taller a la ficha ----------

export const fmtMod = (n: number) => (n ? (n > 0 ? `+${n}` : `${n}`) : "");

/** Ataque de la ficha para un arma del arsenal, con la característica y la competencia del personaje. */
export function attackFor(
  w: HbWeapon,
  c: Pick<Character, "abilities" | "level" | "spellAbility">,
  id: string,
): Attack {
  const m = (a: Ability) => abilityMod(c.abilities[a]);
  const mod =
    w.ability === "finesse"
      ? Math.max(m("str"), m("dex"))
      : w.ability === "spell"
        ? m(c.spellAbility ?? "int")
        : m(w.ability);
  return {
    id,
    name: w.name,
    toHit: mod + proficiencyBonus(c.level) + w.bonus,
    damage: `${w.damage}${fmtMod(mod + w.bonus)}`,
    damageType: w.damageType,
    range: w.range,
    longRange: w.longRange,
  };
}

/** Cómo se ve el arma en la mini. */
export const weaponLook = (w: HbWeapon): Partial<MiniLook> =>
  w.style
    ? { weapon: w.style, weaponColor: w.color, weaponGlow: w.glow || undefined }
    : {};

export function itemFor(x: HbItem | HbWeapon, id: string): Item {
  const note =
    "rarity" in x
      ? [
          x.rarity,
          x.attune ? "requiere sintonía" : "",
          x.charges ? `${x.charges} cargas` : "",
        ]
          .filter(Boolean)
          .join(" · ") + (x.text ? `. ${x.text}` : "")
      : [
          `${x.damage}${fmtMod(x.bonus)} ${x.damageType}`,
          x.range
            ? `alcance ${x.range}${x.longRange ? `/${x.longRange}` : ""} pies`
            : "",
          x.props ?? "",
        ]
          .filter(Boolean)
          .join(" · ");
  return {
    id,
    name: x.name,
    qty: 1,
    weight: x.weight,
    note: note.slice(0, 400),
  };
}
