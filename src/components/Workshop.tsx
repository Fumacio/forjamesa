import { useState } from "react";
import type { Ability, CampaignView, Character } from "../../shared/types.ts";
import { CLASSES, defaultSlots, RACES } from "../../shared/classes.ts";
import { autoFeatures } from "../../shared/features.ts";
import { addItem } from "../../shared/items.ts";
import {
  attackFor,
  emptyHomebrew,
  itemFor,
  RARITIES,
  weaponLook,
  type HbKind,
  type HbTrait,
  type HbWeapon,
  type Homebrew,
} from "../../shared/homebrew.ts";
import type { Dispatch } from "../lib/useCampaign.ts";
import { ask } from "../lib/dialogs.tsx";
import { Modal } from "./ui.tsx";
import { WEAPON_STYLES } from "./LookEditor.tsx";

type Entry = Record<string, unknown> & {
  id?: string;
  author?: string;
  name?: string;
};
type Opts = [string, string][];
type Field =
  | {
      k: string;
      l: string;
      t: "text" | "area" | "color" | "bool";
      hint?: string;
    }
  | { k: string; l: string; t: "num"; min?: number; max?: number }
  | { k: string; l: string; t: "sel"; o: Opts; none?: string }
  | { k: string; l: string; t: "saves" }
  | { k: string; l: string; t: "traits"; levels?: boolean };

const ABIL: Opts = [
  ["str", "Fuerza"],
  ["dex", "Destreza"],
  ["con", "Constitución"],
  ["int", "Inteligencia"],
  ["wis", "Sabiduría"],
  ["cha", "Carisma"],
];
const DAMAGE = [
  "ácido",
  "contundente",
  "cortante",
  "perforante",
  "fuego",
  "frío",
  "relámpago",
  "trueno",
  "veneno",
  "necrótico",
  "radiante",
  "psíquico",
  "fuerza",
];
const DMG: Opts = DAMAGE.map((d) => [d, d[0].toUpperCase() + d.slice(1)]);
const raceBodies = (): Opts =>
  RACES.filter((r) => !r.hb).map((r) => [r.id, r.name]);
const classOutfits = (): Opts =>
  CLASSES.filter((c) => !c.hb).map((c) => [c.id, c.name]);

const KINDS: {
  kind: HbKind;
  label: string;
  one: string;
  add: string;
  blank: Entry;
  fields: () => Field[];
}[] = [
  {
    kind: "weapons",
    label: "Armas",
    one: "arma",
    add: "Nueva arma",
    blank: {
      name: "",
      damage: "1d8",
      damageType: "cortante",
      ability: "str",
      bonus: 0,
      weight: 1,
    },
    fields: () => [
      { k: "name", l: "Nombre", t: "text" },
      { k: "damage", l: "Dados de daño", t: "text", hint: "p. ej. 1d10 o 2d6" },
      { k: "damageType", l: "Tipo de daño", t: "sel", o: DMG },
      {
        k: "ability",
        l: "Ataca con",
        t: "sel",
        o: [
          ["str", "Fuerza"],
          ["dex", "Destreza"],
          ["finesse", "La mejor de FUE o DES (sutil)"],
          ["spell", "Su característica mágica"],
        ],
      },
      { k: "bonus", l: "Bonificador mágico", t: "num", min: -5, max: 10 },
      {
        k: "range",
        l: "Alcance (pies, vacío = cuerpo a cuerpo)",
        t: "num",
        min: 0,
        max: 1000,
      },
      {
        k: "longRange",
        l: "Alcance largo (pies)",
        t: "num",
        min: 0,
        max: 2000,
      },
      { k: "weight", l: "Peso (kg)", t: "num", min: 0, max: 500 },
      { k: "props", l: "Propiedades y efectos", t: "area" },
      {
        k: "style",
        l: "Cómo se ve en la mini",
        t: "sel",
        o: WEAPON_STYLES.map(([id, l]) => [id, l]),
        none: "No cambia la mini",
      },
      { k: "color", l: "Color del arma", t: "color" },
      { k: "glow", l: "Brilla", t: "bool" },
    ],
  },
  {
    kind: "items",
    label: "Objetos mágicos",
    one: "objeto",
    add: "Nuevo objeto",
    blank: { name: "", rarity: "poco común", weight: 0, text: "" },
    fields: () => [
      { k: "name", l: "Nombre", t: "text" },
      {
        k: "rarity",
        l: "Rareza",
        t: "sel",
        o: RARITIES.map((r) => [r, r[0].toUpperCase() + r.slice(1)]),
      },
      { k: "attune", l: "Requiere sintonía", t: "bool" },
      { k: "charges", l: "Cargas", t: "num", min: 0, max: 100 },
      { k: "weight", l: "Peso (kg)", t: "num", min: 0, max: 500 },
      { k: "text", l: "Qué hace", t: "area" },
    ],
  },
  {
    kind: "races",
    label: "Razas",
    one: "raza",
    add: "Nueva raza",
    blank: { name: "", speed: 30, bonus: "", body: "humano", traits: [] },
    fields: () => [
      { k: "name", l: "Nombre", t: "text" },
      { k: "speed", l: "Velocidad (pies)", t: "num", min: 0, max: 120 },
      {
        k: "darkvision",
        l: "Visión en la oscuridad (pies)",
        t: "num",
        min: 0,
        max: 300,
      },
      { k: "small", l: "Tamaño pequeño", t: "bool" },
      {
        k: "bonus",
        l: "Mejoras de característica",
        t: "text",
        hint: "p. ej. +2 FUE, +1 SAB",
      },
      { k: "traits", l: "Rasgos", t: "traits" },
      { k: "body", l: "La mini usa el cuerpo de", t: "sel", o: raceBodies() },
      { k: "look.skin", l: "Piel o pelaje", t: "color" },
      { k: "look.hair", l: "Pelo", t: "color" },
      { k: "look.eyes", l: "Ojos", t: "color" },
      { k: "look.horns", l: "Cuernos", t: "color" },
      { k: "look.stripes", l: "Rayas o tatuajes", t: "color" },
    ],
  },
  {
    kind: "classes",
    label: "Clases",
    one: "clase",
    add: "Nueva clase",
    blank: {
      name: "",
      hitDie: 8,
      saves: ["str", "con"],
      outfit: "guerrero",
      features: [],
    },
    fields: () => [
      { k: "name", l: "Nombre", t: "text" },
      {
        k: "hitDie",
        l: "Dado de golpe",
        t: "sel",
        o: [
          ["6", "d6"],
          ["8", "d8"],
          ["10", "d10"],
          ["12", "d12"],
        ],
      },
      { k: "saves", l: "Salvaciones", t: "saves" },
      {
        k: "spellAbility",
        l: "Lanza conjuros con",
        t: "sel",
        o: ABIL,
        none: "No lanza conjuros",
      },
      {
        k: "caster",
        l: "Espacios de conjuro",
        t: "sel",
        o: [
          ["completo", "Completo (como el mago)"],
          ["medio", "Medio (como el paladín)"],
          ["artifice", "Medio redondeando arriba (artífice)"],
          ["pacto", "De pacto (brujo)"],
        ],
        none: "Sin espacios",
      },
      { k: "prepares", l: "Prepara conjuros cada día", t: "bool" },
      {
        k: "outfit",
        l: "La mini viste como",
        t: "sel",
        o: classOutfits(),
        none: "Ropa interior",
      },
      { k: "features", l: "Rasgos por nivel", t: "traits", levels: true },
    ],
  },
  {
    kind: "spells",
    label: "Conjuros",
    one: "conjuro",
    add: "Nuevo conjuro",
    blank: {
      name: "",
      level: 1,
      time: "Acción",
      range: 60,
      target: "one",
      fx: "proyectil",
      color: "#c9b48a",
      text: "",
    },
    fields: () => [
      { k: "name", l: "Nombre", t: "text" },
      { k: "level", l: "Nivel (0 = truco)", t: "num", min: 0, max: 9 },
      {
        k: "time",
        l: "Tiempo",
        t: "sel",
        o: [
          ["Acción", "Acción"],
          ["Adicional", "Acción adicional"],
          ["Reacción", "Reacción"],
          ["1 minuto", "1 minuto"],
        ],
      },
      {
        k: "range",
        l: "Alcance (pies, 0 = personal)",
        t: "num",
        min: 0,
        max: 5000,
      },
      {
        k: "target",
        l: "Objetivo",
        t: "sel",
        o: [
          ["one", "Una criatura"],
          ["many", "Varias o un área"],
          ["self", "Uno mismo"],
        ],
      },
      { k: "radius", l: "Radio del área (pies)", t: "num", min: 0, max: 300 },
      { k: "attack", l: "Tirada de ataque de conjuro", t: "bool" },
      { k: "save", l: "Salvación", t: "sel", o: ABIL, none: "Sin salvación" },
      {
        k: "onSave",
        l: "Si la supera",
        t: "sel",
        o: [
          ["mitad", "Mitad de daño"],
          ["nada", "Sin efecto"],
          ["igual", "Daño completo"],
        ],
        none: "—",
      },
      { k: "damage", l: "Dados", t: "text", hint: "p. ej. 3d6" },
      { k: "damageType", l: "Tipo de daño", t: "sel", o: DMG, none: "—" },
      { k: "heal", l: "Los dados curan", t: "bool" },
      {
        k: "up",
        l: "Dados extra por nivel superior",
        t: "num",
        min: 0,
        max: 9,
      },
      { k: "concentration", l: "Concentración", t: "bool" },
      {
        k: "fx",
        l: "Efecto en el tablero",
        t: "sel",
        o: [
          ["proyectil", "Proyectil"],
          ["onda", "Onda"],
          ["aura", "Aura"],
        ],
      },
      { k: "color", l: "Color del efecto", t: "color" },
      { k: "text", l: "Descripción", t: "area" },
    ],
  },
  {
    kind: "features",
    label: "Rasgos y dotes",
    one: "rasgo",
    add: "Nuevo rasgo",
    blank: { name: "", source: "Dote", text: "" },
    fields: () => [
      { k: "name", l: "Nombre", t: "text" },
      { k: "source", l: "Tipo", t: "text", hint: "Dote, Don, Bendición…" },
      { k: "text", l: "Qué hace", t: "area" },
      {
        k: "uses",
        l: "Usos por descanso (0 = pasivo)",
        t: "num",
        min: 0,
        max: 20,
      },
      {
        k: "rest",
        l: "Se recupera con",
        t: "sel",
        o: [
          ["largo", "Descanso largo"],
          ["corto", "Descanso corto"],
        ],
      },
    ],
  },
];

const get = (e: Entry, path: string): unknown =>
  path
    .split(".")
    .reduce<unknown>(
      (o, k) => (o as Record<string, unknown> | undefined)?.[k],
      e,
    );
function setPath(e: Entry, path: string, v: unknown): Entry {
  const [k, sub] = path.split(".");
  if (!sub) return { ...e, [k]: v };
  const inner = { ...((e[k] as Record<string, unknown>) ?? {}), [sub]: v };
  if (v === undefined) delete inner[sub];
  return { ...e, [k]: inner };
}
const uid = () => Math.random().toString(36).slice(2, 10);

/** Taller de homebrew de la campaña; con `target`, cada entrada se puede dar a ese personaje. */
export default function Workshop({
  state,
  dispatch,
  target,
  onClose,
}: {
  state: CampaignView;
  dispatch: Dispatch;
  target?: { c: Character; set: (p: Partial<Character>) => void };
  onClose: () => void;
}) {
  const hb: Homebrew = state.homebrew ?? emptyHomebrew();
  const [tab, setTab] = useState<HbKind>("weapons");
  const [draft, setDraft] = useState<Entry | null>(null);
  const [given, setGiven] = useState("");
  const def = KINDS.find((k) => k.kind === tab)!;
  const list = hb[tab] as unknown as Entry[];
  const me = state.me.name.toLowerCase();
  const canEdit = (e: Entry) =>
    !e.id || state.me.isGm || (e.author ?? "").toLowerCase() === me;
  const saved = draft?.id ? list.find((x) => x.id === draft.id) : undefined;

  const save = async () => {
    if (!draft?.name?.toString().trim()) return;
    // Lo nuevo aparece en la lista con el id que le da el servidor
    if (
      (await dispatch({ type: "homebrew/save", kind: tab, entry: draft })) &&
      !draft.id
    )
      setDraft(null);
  };
  const remove = async (e: Entry) => {
    if (
      await ask(
        `¿Borrar «${e.name}» del Taller? Los personajes que ya lo tienen lo conservan.`,
        { confirm: "Borrar", danger: true },
      )
    ) {
      if (await dispatch({ type: "homebrew/delete", kind: tab, id: e.id! }))
        setDraft(null);
    }
  };

  /** Pasa la entrada a la ficha del personaje. */
  const give = (e: Entry) => {
    if (!target) return;
    const { c, set } = target;
    switch (tab) {
      case "weapons": {
        const w = e as unknown as HbWeapon;
        set({
          attacks: [...c.attacks, attackFor(w, c, uid())],
          items: addItem(c.items ?? [], itemFor(w, uid())),
          ...(w.style ? { look: { ...c.look, ...weaponLook(w) } } : {}),
        });
        break;
      }
      case "items":
        set({ items: addItem(c.items ?? [], itemFor(e as never, uid())) });
        break;
      case "races": {
        const r = e as unknown as Homebrew["races"][number];
        set({ race: r.name, speed: r.speed, darkvision: r.darkvision });
        break;
      }
      case "classes": {
        const x = e as unknown as Homebrew["classes"][number];
        const slots = x.caster
          ? defaultSlots({ className: x.name, level: c.level })
          : undefined;
        set({
          className: x.name,
          saveProficiencies: x.saves,
          ...(x.spellAbility ? { spellAbility: x.spellAbility } : {}),
          ...(slots ? { slots } : {}),
        });
        break;
      }
      case "spells": {
        if (c.spells?.some((s) => s.id === e.id)) break;
        const { author: _a, ...data } = e;
        set({
          spells: [...(c.spells ?? []), { id: e.id!, data: data as never }],
        });
        break;
      }
      case "features": {
        const f = e as unknown as Homebrew["features"][number];
        set({
          features: [
            ...(c.features ?? autoFeatures(c)),
            {
              name: f.name,
              text: f.text,
              source: f.source,
              uses: f.uses,
              rest: f.uses ? f.rest : undefined,
            },
          ],
        });
        break;
      }
    }
    setGiven(`${e.name} → ${c.name}`);
  };

  const field = (f: Field) => {
    if (!draft) return null;
    const v = get(draft, f.k);
    const put = (x: unknown) => setDraft(setPath(draft, f.k, x));
    const ro = !canEdit(draft);
    switch (f.t) {
      case "text":
        return (
          <input
            value={(v as string) ?? ""}
            onChange={(e) => put(e.target.value)}
            placeholder={f.hint}
            readOnly={ro}
          />
        );
      case "area":
        return (
          <textarea
            rows={3}
            value={(v as string) ?? ""}
            onChange={(e) => put(e.target.value)}
            readOnly={ro}
          />
        );
      case "num":
        return (
          <input
            type="number"
            min={f.min}
            max={f.max}
            value={v === undefined || v === null ? "" : String(v)}
            onChange={(e) =>
              put(e.target.value === "" ? undefined : Number(e.target.value))
            }
            readOnly={ro}
          />
        );
      case "bool":
        return (
          <input
            type="checkbox"
            checked={!!v}
            onChange={(e) => put(e.target.checked || undefined)}
            disabled={ro}
          />
        );
      case "color":
        return (
          <span className="row gap">
            <input
              type="checkbox"
              checked={!!v}
              onChange={(e) => put(e.target.checked ? "#8a6a4a" : undefined)}
              disabled={ro}
              aria-label={`Usar ${f.l}`}
            />
            <input
              type="color"
              value={(v as string) ?? "#8a6a4a"}
              onChange={(e) => put(e.target.value)}
              disabled={ro}
              className={v ? "" : "off"}
            />
          </span>
        );
      case "sel":
        return (
          <select
            value={v === undefined || v === null ? "" : String(v)}
            onChange={(e) =>
              put(
                e.target.value === ""
                  ? undefined
                  : f.k === "hitDie"
                    ? Number(e.target.value)
                    : e.target.value,
              )
            }
            disabled={ro}
          >
            {f.none !== undefined && <option value="">{f.none}</option>}
            {f.o.map(([val, l]) => (
              <option key={val} value={val}>
                {l}
              </option>
            ))}
          </select>
        );
      case "saves": {
        const s = (v as Ability[]) ?? ["str", "con"];
        return (
          <span className="row gap">
            {[0, 1].map((i) => (
              <select
                key={i}
                value={s[i]}
                onChange={(e) =>
                  put(i ? [s[0], e.target.value] : [e.target.value, s[1]])
                }
                disabled={ro}
              >
                {ABIL.map(([val, l]) => (
                  <option key={val} value={val}>
                    {l}
                  </option>
                ))}
              </select>
            ))}
          </span>
        );
      }
      case "traits": {
        const ts = (v as HbTrait[]) ?? [];
        const upd = (i: number, p: Partial<HbTrait>) =>
          put(ts.map((t, j) => (j === i ? { ...t, ...p } : t)));
        return (
          <div className="hb-traits">
            {ts.map((t, i) => (
              <div key={i} className="hb-trait">
                <div className="row gap wrap">
                  {f.levels && (
                    <label className="inline small">
                      Nivel
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={t.level ?? 1}
                        onChange={(e) =>
                          upd(i, { level: Number(e.target.value) })
                        }
                        readOnly={ro}
                      />
                    </label>
                  )}
                  <input
                    value={t.name}
                    onChange={(e) => upd(i, { name: e.target.value })}
                    placeholder="Nombre del rasgo"
                    readOnly={ro}
                  />
                  <label
                    className="inline small"
                    title="Usos por descanso; 0 = pasivo"
                  >
                    Usos
                    <input
                      type="number"
                      min={0}
                      max={20}
                      value={t.uses ?? 0}
                      onChange={(e) =>
                        upd(i, { uses: Number(e.target.value) || undefined })
                      }
                      readOnly={ro}
                    />
                  </label>
                  {!!t.uses && (
                    <select
                      value={t.rest ?? "largo"}
                      onChange={(e) =>
                        upd(i, { rest: e.target.value as "corto" | "largo" })
                      }
                      disabled={ro}
                    >
                      <option value="largo">Descanso largo</option>
                      <option value="corto">Descanso corto</option>
                    </select>
                  )}
                  {!ro && (
                    <button
                      className="btn tiny ghost"
                      onClick={() => put(ts.filter((_, j) => j !== i))}
                      aria-label="Quitar rasgo"
                    >
                      ✕
                    </button>
                  )}
                </div>
                <textarea
                  rows={2}
                  value={t.text}
                  onChange={(e) => upd(i, { text: e.target.value })}
                  placeholder="Qué hace"
                  readOnly={ro}
                />
              </div>
            ))}
            {!ro && (
              <button
                className="btn tiny"
                onClick={() =>
                  put([
                    ...ts,
                    { name: "", text: "", ...(f.levels ? { level: 1 } : {}) },
                  ])
                }
              >
                + Rasgo
              </button>
            )}
          </div>
        );
      }
    }
  };

  return (
    <Modal title="Taller de la campaña" onClose={onClose} wide>
      <p className="muted small">
        Armas, objetos, razas, clases, conjuros y rasgos propios de esta
        campaña. Los crea cualquiera de la mesa; solo quien los creó o el DM
        puede cambiarlos.
        {target ? ` Con «Dar a ${target.c.name}» pasan a su ficha.` : ""}
      </p>
      <div className="hb-tabs" role="tablist">
        {KINDS.map((k) => (
          <button
            key={k.kind}
            role="tab"
            aria-selected={tab === k.kind}
            className={`btn small ${tab === k.kind ? "primary" : ""}`}
            onClick={() => {
              setTab(k.kind);
              setDraft(null);
            }}
          >
            {k.label} <span className="muted">{hb[k.kind].length}</span>
          </button>
        ))}
      </div>
      <div className="hb-split">
        <div className="hb-list">
          <button
            className="btn small primary"
            onClick={() => setDraft({ ...def.blank })}
          >
            + {def.add}
          </button>
          {list.length === 0 && (
            <p className="muted small">
              Todavía no hay {def.label.toLowerCase()} en el Taller.
            </p>
          )}
          {list.map((e) => (
            <div
              key={e.id}
              className={`hb-item ${draft?.id === e.id ? "active" : ""}`}
            >
              <button
                className="hb-pick"
                onClick={() => setDraft(structuredClone(e))}
              >
                <strong>{e.name}</strong>
                <span className="muted small">de {e.author || "DM"}</span>
              </button>
              {target && (
                <button
                  className="btn tiny"
                  onClick={() => give(e)}
                  title={`Pasar a la ficha de ${target.c.name}`}
                >
                  Dar a {target.c.name.split(" ")[0]}
                </button>
              )}
            </div>
          ))}
          {given && <p className="small hb-given">Listo: {given}</p>}
        </div>
        <div className="hb-form">
          {draft ? (
            <>
              {def.fields().map((f) => (
                <label
                  key={f.k}
                  className={`hb-field ${f.t === "area" || f.t === "traits" ? "full" : ""}`}
                >
                  <span>{f.l}</span>
                  {field(f)}
                </label>
              ))}
              <div className="row gap hb-actions">
                {canEdit(draft) && (
                  <button
                    className="btn primary"
                    onClick={save}
                    disabled={!String(draft.name ?? "").trim()}
                  >
                    {draft.id ? "Guardar cambios" : "Crear"}
                  </button>
                )}
                {saved && canEdit(draft) && (
                  <button
                    className="btn danger ghost"
                    onClick={() => remove(saved)}
                  >
                    Borrar
                  </button>
                )}
                {!canEdit(draft) && (
                  <span className="muted small">
                    Lo creó {draft.author}: solo esa persona o el DM pueden
                    cambiarlo.
                  </span>
                )}
              </div>
            </>
          ) : (
            <p className="muted">Elige una entrada o crea una nueva.</p>
          )}
        </div>
      </div>
    </Modal>
  );
}
