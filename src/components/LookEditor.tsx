import { lazy, Suspense, useRef, useState } from "react";
import type { Character } from "../../shared/types.ts";
import {
  ARMORS,
  OFFHAND,
  WEAPONS,
  type MiniLook,
} from "../../shared/miniLook.ts";
import { uploadImage } from "../lib/useCampaign.ts";
import DrawPad, { type DrawPadHandle } from "./DrawPad.tsx";
import { CLASSES } from "../../shared/classes.ts";
import { Modal } from "./ui.tsx";

const MiniPreview = lazy(() => import("./MiniPreview.tsx"));

type K = keyof MiniLook;
type Field =
  | { k: K; l: string; t: "color"; d: string }
  | {
      k: K;
      l: string;
      t: "sel";
      o: readonly (readonly [string, string, string?])[];
    }
  | { k: K; l: string; t: "bool" }
  | { k: K; l: string; t: "num"; min: number; max: number }
  | { k: "hat"; l: string; t: "nohat" };

const HAIR: [string, string][] = [
  ["corto", "Corto"],
  ["largo", "Largo"],
  ["alborotado", "Alborotado"],
  ["cresta", "Cresta"],
  ["mono", "Moño"],
  ["rastas", "Rastas"],
  ["ninguno", "Calvo"],
];
const BEARD: [string, string][] = [
  ["larga", "Larga"],
  ["corta", "Corta"],
  ["trenzada", "Trenzada"],
];
const EARS: [string, string][] = [
  ["punta", "En punta"],
  ["chica", "Chicas"],
  ["ancha", "Anchas"],
  ["gato", "De gato"],
  ["vaca", "De vaca"],
];
const GOGGLES: [string, string][] = [
  ["ojos", "Gafas en los ojos"],
  ["frente", "Gafas en la frente"],
  ["visor", "Visor"],
];
export const WEAPON_STYLES = WEAPONS;
const OFFHAND_STYLES = WEAPONS.filter(([id]) => OFFHAND.includes(id));

const GROUPS: { title: string; fields: Field[] }[] = [
  {
    title: "Cuerpo",
    fields: [
      { k: "skin", l: "Piel o pelaje", t: "color", d: "#d9a882" },
      { k: "belly", l: "Pecho o vientre", t: "color", d: "#e8c39a" },
      { k: "hair", l: "Pelo", t: "color", d: "#5a3a22" },
      { k: "hairStyle", l: "Peinado", t: "sel", o: HAIR },
      { k: "beard", l: "Barba", t: "color", d: "#5a3a22" },
      { k: "beardStyle", l: "Tipo de barba", t: "sel", o: BEARD },
      { k: "eyes", l: "Ojos", t: "color", d: "#3a2312" },
      { k: "glow", l: "Ojos que brillan", t: "bool" },
      { k: "ears", l: "Orejas", t: "sel", o: EARS },
      { k: "horns", l: "Cuernos (color)", t: "color", d: "#e8dcc4" },
      { k: "stripes", l: "Rayas o tatuajes", t: "color", d: "#333337" },
      { k: "stripesGlow", l: "Rayas que brillan", t: "bool" },
      { k: "scale", l: "Altura", t: "num", min: 0.4, max: 1.6 },
      { k: "width", l: "Anchura", t: "num", min: 0.6, max: 1.6 },
      { k: "bulk", l: "Corpulencia", t: "num", min: 0.7, max: 1.5 },
    ],
  },
  {
    title: "Ropa",
    fields: [
      {
        k: "outfit",
        l: "Ropa de la clase",
        t: "sel",
        o: CLASSES.filter((c) => !c.hb).map((c) => [c.id, c.name]),
      },
      { k: "dye", l: "Color de la tela", t: "color", d: "#55703c" },
      { k: "plain", l: "Sin accesorios de la clase", t: "bool" },
      { k: "hat", l: "Sin sombrero ni yelmo", t: "nohat" },
      { k: "hood", l: "Capucha caída", t: "color", d: "#3c2354" },
      { k: "scarf", l: "Bufanda", t: "color", d: "#2a2422" },
      { k: "coat", l: "Abrigo largo", t: "color", d: "#5a3e2c" },
      { k: "cape", l: "Capa", t: "color", d: "#4a1f52" },
    ],
  },
  {
    title: "Armadura",
    fields: [
      { k: "armor", l: "Armadura de D&D", t: "sel", o: ARMORS },
      { k: "armorColor", l: "Color de la armadura", t: "color", d: "#a8aeb6" },
      { k: "shield", l: "Escudo", t: "color", d: "#7a4e2a" },
      { k: "chestplate", l: "Peto", t: "color", d: "#a8aeb6" },
      { k: "pauldrons", l: "Hombreras con púas", t: "color", d: "#9aa0a8" },
      { k: "spikes", l: "Púas de hueso", t: "color", d: "#cbb89a" },
      { k: "feathers", l: "Hombreras de plumas", t: "color", d: "#eef0f8" },
      { k: "gauntlets", l: "Guanteletes", t: "color", d: "#3a2c26" },
      {
        k: "gauntletGlow",
        l: "Vetas de los guanteletes",
        t: "color",
        d: "#ff8a2a",
      },
      { k: "wraps", l: "Vendas de cuero", t: "color", d: "#4a3222" },
    ],
  },
  {
    title: "Cara y adornos",
    fields: [
      { k: "goggles", l: "Gafas", t: "sel", o: GOGGLES },
      { k: "thirdEye", l: "Tercer ojo", t: "color", d: "#2a2a2a" },
      { k: "cracks", l: "Grietas que brillan", t: "color", d: "#ff8a2a" },
      { k: "scars", l: "Cicatrices", t: "color", d: "#8a1c1c" },
      { k: "earring", l: "Aros", t: "color", d: "#d9a83a" },
      { k: "amulet", l: "Amuleto", t: "color", d: "#c9a03a" },
    ],
  },
  {
    title: "Arma y magia",
    fields: [
      { k: "weapon", l: "Arma en la mano", t: "sel", o: WEAPON_STYLES },
      { k: "offhand", l: "En la otra mano", t: "sel", o: OFFHAND_STYLES },
      { k: "weaponColor", l: "Color del arma", t: "color", d: "#b9c0c8" },
      { k: "weaponGlow", l: "Arma que brilla", t: "bool" },
      { k: "gem", l: "Gema del bastón", t: "color", d: "#4f8fff" },
      { k: "handFx", l: "Magia en la otra mano", t: "color", d: "#5fa8ff" },
      { k: "quiver", l: "Carcaj", t: "color", d: "#4a2e1c" },
      { k: "arrows", l: "Plumas de las flechas", t: "color", d: "#e8e0cc" },
    ],
  },
];

/** Personalizador de la miniatura 3D: cuerpo, ropa, armadura, adornos y arma, con vista previa. */
export default function LookEditor({
  c,
  campaignId,
  onSave,
  onClose,
}: {
  c: Character;
  campaignId: string;
  onSave: (look: MiniLook | undefined) => void;
  onClose: () => void;
}) {
  const [look, setLook] = useState<MiniLook>(c.look ?? {});
  const [mode, setMode] = useState<"armar" | "dibujar">(
    c.look?.drawing ? "dibujar" : "armar",
  );
  const pad = useRef<DrawPadHandle>(null);
  const kept = useRef(c.look?.drawing); // el dibujo guardado, mientras se arma
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const refresh = () => {
    const snap = pad.current?.snapshot();
    setLook((l) => ({
      ...l,
      drawing: snap ? snap.toDataURL("image/png") : undefined,
    }));
  };
  const save = async () => {
    if (mode === "armar") {
      const { drawing: _, ...rest } = look;
      return onSave(Object.keys(rest).length ? rest : undefined);
    }
    if (look.drawing && !look.drawing.startsWith("data:")) return onSave(look);
    const snap = pad.current?.snapshot();
    if (!snap) return setError("Dibujá algo antes de guardar.");
    setBusy(true);
    setError("");
    try {
      const blob = await new Promise<Blob | null>((r) =>
        snap.toBlob(r, "image/png"),
      );
      if (!blob) throw new Error("No se pudo guardar el dibujo");
      const url = await uploadImage(
        campaignId,
        new File([blob], "mini.png", { type: "image/png" }),
      );
      onSave({ ...look, drawing: url });
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar el dibujo");
      setBusy(false);
    }
  };
  const switchTo = (m: "armar" | "dibujar") => {
    if (m === mode) return;
    setMode(m);
    setError("");
    setLook((l) => {
      if (m === "armar") {
        kept.current = l.drawing;
        const { drawing: _, ...rest } = l;
        return rest;
      }
      return { ...l, drawing: kept.current };
    });
  };
  const put = (k: K, v: unknown) =>
    setLook((l) => {
      const next = { ...l, [k]: v } as Record<string, unknown>;
      if (v === undefined || v === "") delete next[k];
      return next as MiniLook;
    });
  const val = (k: K) => (look as Record<string, unknown>)[k];

  const control = (f: Field) => {
    switch (f.t) {
      case "color": {
        const v = val(f.k) as string | undefined;
        return (
          <>
            <input
              type="checkbox"
              checked={!!v}
              onChange={(e) => put(f.k, e.target.checked ? f.d : undefined)}
              aria-label={`Usar ${f.l}`}
            />
            <input
              type="color"
              value={v ?? f.d}
              onChange={(e) => put(f.k, e.target.value)}
              aria-label={f.l}
              className={v ? "" : "off"}
            />
          </>
        );
      }
      case "sel":
        return (
          <select
            value={(val(f.k) as string) ?? ""}
            onChange={(e) => put(f.k, e.target.value || undefined)}
            aria-label={f.l}
          >
            <option value="">
              {f.k === "outfit" ? "La de su clase" : "—"}
            </option>
            {[...new Set(f.o.map((o) => o[2] ?? ""))].map((grp) => {
              const opts = f.o
                .filter((o) => (o[2] ?? "") === grp)
                .map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ));
              return grp ? (
                <optgroup key={grp} label={grp}>
                  {opts}
                </optgroup>
              ) : (
                opts
              );
            })}
          </select>
        );
      case "bool":
        return (
          <input
            type="checkbox"
            checked={!!val(f.k)}
            onChange={(e) => put(f.k, e.target.checked || undefined)}
            aria-label={f.l}
          />
        );
      case "nohat":
        return (
          <input
            type="checkbox"
            checked={look.hat === false}
            onChange={(e) => put("hat", e.target.checked ? false : undefined)}
            aria-label={f.l}
          />
        );
      case "num": {
        const v = val(f.k) as number | undefined;
        return (
          <>
            <input
              type="checkbox"
              checked={v !== undefined}
              onChange={(e) => put(f.k, e.target.checked ? 1 : undefined)}
              aria-label={`Cambiar ${f.l}`}
            />
            <input
              type="range"
              min={f.min}
              max={f.max}
              step={0.02}
              value={v ?? 1}
              onChange={(e) => put(f.k, Number(e.target.value))}
              aria-label={f.l}
              className={v === undefined ? "off" : ""}
            />
            <span className="muted small look-num">
              {v === undefined ? "normal" : `${Math.round(v * 100)}%`}
            </span>
          </>
        );
      }
    }
  };

  return (
    <Modal title={`Personalizar la mini de ${c.name}`} onClose={onClose} wide>
      <div className="look-editor">
        <div className="look-side">
          <Suspense fallback={<div className="mini-preview big" />}>
            <MiniPreview
              race={c.race}
              className={c.className}
              look={look}
              big
            />
          </Suspense>
          <p className="muted small">
            Arrástrala para girarla. Los cambios se ven al momento; se guardan
            al tocar Guardar.
          </p>
          <div className="row gap wrap">
            <button className="btn primary" onClick={save} disabled={busy}>
              {busy ? "Guardando…" : "Guardar"}
            </button>
            <button
              className="btn"
              onClick={() => {
                setLook({});
                kept.current = undefined;
                pad.current?.clear();
              }}
              title="Vuelve al aspecto de su raza y clase"
            >
              Quitar todo
            </button>
            <button className="btn ghost" onClick={onClose}>
              Cancelar
            </button>
          </div>
        </div>
        <div className="look-main">
          <div
            className="look-seg look-mode"
            role="tablist"
            aria-label="Cómo hacer la mini"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "armar"}
              className={mode === "armar" ? "on" : ""}
              onClick={() => switchTo("armar")}
            >
              Armarla por piezas
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "dibujar"}
              className={mode === "dibujar" ? "on" : ""}
              onClick={() => switchTo("dibujar")}
            >
              Dibujarla
            </button>
          </div>
          {error && <p className="error small">{error}</p>}
          {mode === "dibujar" ? (
            <DrawPad
              ref={pad}
              initial={kept.current ?? c.look?.drawing}
              onChange={refresh}
            />
          ) : (
            <div className="look-fields">
              {GROUPS.map((g) => (
                <fieldset key={g.title}>
                  <legend>{g.title}</legend>
                  {g.fields.map((f) => (
                    <label key={f.k} className="look-row">
                      <span>{f.l}</span>
                      <span className="look-ctl">{control(f)}</span>
                    </label>
                  ))}
                </fieldset>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
