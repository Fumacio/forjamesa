import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { Ability, CampaignView, Character } from "../../shared/types.ts";
import { ABILITIES } from "../../shared/types.ts";
import {
  ABILITY_LABEL,
  ABILITY_NAME,
  abilityMod,
  defaultAbilities,
  proficiencyBonus,
  TOKEN_COLORS,
} from "../../shared/rules.ts";
import { critDamage, formatMod } from "../../shared/dice.ts";
import {
  CLASS_BY_ID,
  CLASSES,
  classLevels,
  defaultSlots,
  raceInfo,
  RACES,
} from "../../shared/classes.ts";
import { resourcesOf, SUBCLASSES } from "../../shared/features.ts";
import { skillBonus, SKILLS } from "../../shared/rules.ts";
import { attacksPerAction } from "../../shared/turns.ts";
import type { Dispatch } from "../lib/useCampaign.ts";
import { uploadImage } from "../lib/useCampaign.ts";
import { uid } from "../lib/session.ts";
import { createPortal } from "react-dom";
import { Avatar, classIcon, Icon, NumberField } from "./ui.tsx";
import { ask, notify } from "../lib/dialogs.tsx";
import { isPrivateRoll } from "../lib/rollPrefs.ts";
import { FeatureEditor, SkillEditor, SlotEditor } from "./SheetSections.tsx";
import SpellBook from "./SpellBook.tsx";
import { Resources } from "./TurnTrack.tsx";
import { startTokenDrag } from "../lib/tokenDrag.ts";
import ImportWizard, { type Paste } from "./ImportWizard.tsx";
import OtherCampaigns from "./OtherCampaigns.tsx";
import { Inventory, LevelUp } from "./Inventory.tsx";
import { charDarkvision } from "../../shared/vision.ts";

const MiniPreview = lazy(() => import("./MiniPreview.tsx"));
const LookEditor = lazy(() => import("./LookEditor.tsx"));
const Workshop = lazy(() => import("./Workshop.tsx"));

function blank(player: string, n: number): Character {
  return {
    id: "",
    name: "Nuevo personaje",
    player,
    race: "Humano",
    className: "Guerrero",
    level: 1,
    ac: 12,
    maxHp: 10,
    hp: 10,
    tempHp: 0,
    speed: 30,
    abilities: defaultAbilities(),
    saveProficiencies: [],
    attacks: [],
    color: TOKEN_COLORS[n % TOKEN_COLORS.length],
    imageUrl: "",
    notes: "",
    updatedAt: 0,
  };
}

export default function CharactersTab({
  state,
  dispatch,
  campaignId,
  pasted,
  onPasted,
}: {
  state: CampaignView;
  dispatch: Dispatch;
  campaignId: string;
  /** Ficha de Nivel20 pegada en la mesa: abre el asistente ya leída. */
  pasted?: Paste | null;
  onPasted?: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(
    () =>
      (
        state.characters.find(
          (c) =>
            c.player && c.player.toLowerCase() === state.me.name.toLowerCase(),
        ) ?? state.characters[0]
      )?.id ?? null,
  );
  const [importing, setImporting] = useState(false);
  const [workshop, setWorkshop] = useState(false);
  const isGm = state.me.isGm;
  const selected = state.characters.find((c) => c.id === selectedId) ?? null;

  const create = async () => {
    // El servidor asigna el id; seleccionamos el personaje nuevo cuando llegue el estado
    pendingSelect.current = new Set(state.characters.map((c) => c.id));
    if (
      !(await dispatch({
        type: "character/upsert",
        character: blank(isGm ? "" : state.me.name, state.characters.length),
      }))
    )
      pendingSelect.current = null;
  };
  const canPlace = (c: Character) =>
    isGm || c.player.toLowerCase() === state.me.name.toLowerCase();
  const pendingSelect = useRef<Set<string> | null>(null);
  const latest = useRef(state.characters);
  latest.current = state.characters;
  useEffect(() => {
    if (pendingSelect.current) {
      const nuevo = state.characters.find(
        (c) => !pendingSelect.current!.has(c.id),
      );
      if (nuevo) {
        setSelectedId(nuevo.id);
        pendingSelect.current = null;
      }
    }
  }, [state.characters]);

  return (
    <div className="split">
      <aside className="list-pane">
        <div className="panel-head">
          <h3>Personajes</h3>
          <span className="spacer" />
          <button className="btn small" onClick={() => setImporting(true)}>
            Importar de Nivel20
          </button>
          <button
            className="btn small"
            onClick={() => setWorkshop(true)}
            title="Armas, objetos, razas, clases, conjuros y rasgos propios de la campaña"
          >
            Taller
          </button>
          <button className="btn small primary" onClick={create}>
            Nuevo personaje
          </button>
        </div>
        {state.characters.length === 0 && (
          <p className="muted small empty">
            Todavía no hay personajes. ¡Crea el primero!
          </p>
        )}
        {state.characters.some(
          (c) =>
            canPlace(c) &&
            !state.tokens.some((t) => t.kind === "pc" && t.refId === c.id),
        ) && (
          <p className="muted small drag-tip">
            Arrastra un personaje al mapa para ponerlo en la mesa.
          </p>
        )}
        {state.characters.length > 0 && (
          <h4 className="char-group">{state.name}</h4>
        )}
        {state.characters.map((c) => (
          <button
            key={c.id}
            className={`list-item ${c.id === selectedId ? "active" : ""} ${canPlace(c) ? "grab" : ""}`}
            title={
              canPlace(c)
                ? "Arrástralo al mapa para ponerlo en la mesa"
                : undefined
            }
            onClick={() => setSelectedId(c.id)}
            onPointerDown={
              canPlace(c)
                ? (e) =>
                    startTokenDrag(e, {
                      kind: "character",
                      id: c.id,
                      name: c.name,
                      size: 1,
                    })
                : undefined
            }
          >
            <Avatar
              name={c.name}
              color={c.color}
              imageUrl={c.imageUrl}
              icon={classIcon(c.className)}
              size={40}
            />
            <div>
              <strong>{c.name}</strong>
              <div className="muted small">
                {c.race} · {c.className} {c.level}
                {c.player ? ` · ${c.player}` : " · PNJ"}
              </div>
            </div>
            <span className="hp-mini">
              {c.hp}/{c.maxHp}
            </span>
          </button>
        ))}
        {isGm && (
          <OtherCampaigns
            state={state}
            dispatch={dispatch}
            campaignId={campaignId}
          />
        )}
      </aside>
      <section className="detail-pane">
        {selected ? (
          <CharacterSheet
            key={selected.id}
            character={selected}
            state={state}
            dispatch={dispatch}
            campaignId={campaignId}
            onDeleted={() => setSelectedId(null)}
          />
        ) : (
          <div className="empty-detail muted">
            Selecciona o crea un personaje.
          </div>
        )}
      </section>
      {workshop &&
        createPortal(
          <Suspense fallback={null}>
            <Workshop
              state={state}
              dispatch={dispatch}
              onClose={() => setWorkshop(false)}
            />
          </Suspense>,
          document.body,
        )}
      {(importing || pasted) &&
        createPortal(
          <ImportWizard
            {...{ state, dispatch, campaignId }}
            initial={pasted}
            onClose={(updated, created) => {
              setImporting(false);
              onPasted?.();
              if (updated) setSelectedId(updated);
              // El id del nuevo lo pone el servidor: se selecciona cuando llegue
              if (created) {
                const fresh = latest.current.find((x) => !created.has(x.id));
                if (fresh) setSelectedId(fresh.id);
                else pendingSelect.current = created;
              }
            }}
          />,
          document.body,
        )}
    </div>
  );
}

function CharacterSheet({
  character,
  state,
  dispatch,
  campaignId,
  onDeleted,
}: {
  character: Character;
  state: CampaignView;
  dispatch: Dispatch;
  campaignId: string;
  onDeleted: () => void;
}) {
  const isGm = state.me.isGm;
  const editable =
    isGm || character.player.toLowerCase() === state.me.name.toLowerCase();
  const [c, setC] = useState(character);
  const [saved, setSaved] = useState(true);
  const [leveling, setLeveling] = useState(false);
  const [styling, setStyling] = useState(false);
  const [workshop, setWorkshop] = useState(false);
  const timer = useRef<number>();
  const dirty = useRef(false);

  // Si llega una versión nueva del servidor y no estamos editando, la tomamos
  useEffect(() => {
    if (!dirty.current) setC(character);
  }, [character]);

  const set = (patch: Partial<Character>) => {
    if (!editable) return;
    const next = { ...c, ...patch };
    setC(next);
    setSaved(false);
    dirty.current = true;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      await dispatch({ type: "character/upsert", character: next });
      dirty.current = false;
      setSaved(true);
    }, 700);
  };

  const prof = proficiencyBonus(c.level);
  const mod = (a: Ability) => abilityMod(c.abilities[a]);
  const roll = (expression: string, label: string) =>
    dispatch({
      type: "chat/roll",
      expression,
      label: `${c.name}: ${label}`,
      whisper: isPrivateRoll(),
    });
  const onTable = state.tokens.some((t) => t.kind === "pc" && t.refId === c.id);

  /** Al elegir una clase de la lista se ponen sus salvaciones y sus espacios de conjuro. */
  const pickClass = (className: string) => {
    const cls = CLASSES.find((x) => x.name === className);
    const slots = cls?.caster ? defaultSlots({ ...c, className }) : undefined;
    set({
      className,
      ...(cls && className !== c.className
        ? {
            saveProficiencies: cls.saves,
            ...(slots ? { slots, spellAbility: cls.spellAbility } : {}),
          }
        : {}),
    });
  };
  const dice = classLevels(c).map(
    (x) => `${x.level}d${CLASS_BY_ID.get(x.name)!.hitDie}`,
  );
  const caster =
    !!c.spells?.length ||
    (c.slots ?? []).some(Boolean) ||
    classLevels(c).some((x) => CLASS_BY_ID.get(x.name)?.caster);
  const diceLeft = c.level - (character.resUsed?.dados ?? 0);

  const onPortrait = async (f?: File) => {
    if (!f) return;
    try {
      set({ imageUrl: await uploadImage(campaignId, f) });
    } catch (e) {
      notify((e as Error).message);
    }
  };

  return (
    <div className={`sheet ${editable ? "" : "readonly"}`}>
      <div className="sheet-head">
        <label className="portrait" title={editable ? "Cambiar retrato" : ""}>
          <Avatar
            name={c.name}
            color={c.color}
            imageUrl={c.imageUrl}
            icon={classIcon(c.className)}
            size={92}
          />
          {editable && (
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => onPortrait(e.target.files?.[0])}
            />
          )}
        </label>
        <div className="sheet-title">
          <input
            className="name-input"
            value={c.name}
            onChange={(e) => set({ name: e.target.value })}
            readOnly={!editable}
          />
          <div className="row gap wrap">
            <input
              list="races"
              value={c.race}
              onChange={(e) => {
                const r = RACES.find((x) => x.name === e.target.value);
                set({
                  race: e.target.value,
                  ...(r
                    ? {
                        speed: r.speed,
                        ...(r.hb ? { darkvision: r.darkvision } : {}),
                      }
                    : {}),
                });
              }}
              placeholder="Raza"
              aria-label="Raza"
              title={
                raceInfo(c.race)
                  ? `${raceInfo(c.race)!.name}: ${raceInfo(c.race)!.bonus}`
                  : undefined
              }
              readOnly={!editable}
            />
            <datalist id="races">
              {RACES.map((x) => (
                <option key={x.id} value={x.name} />
              ))}
            </datalist>
            <input
              list="classes"
              value={c.className}
              onChange={(e) => pickClass(e.target.value)}
              placeholder="Sin clase"
              aria-label="Clase"
              readOnly={!editable}
            />
            <datalist id="classes">
              {CLASSES.map((x) => (
                <option key={x.id} value={x.name} />
              ))}
            </datalist>
            <input
              list="subclasses"
              value={c.subclass ?? ""}
              onChange={(e) => set({ subclass: e.target.value })}
              placeholder="Subclase"
              aria-label="Subclase"
              readOnly={!editable}
            />
            <datalist id="subclasses">
              {classLevels(c)
                .flatMap((x) => SUBCLASSES[x.name] ?? [])
                .map((x) => (
                  <option key={x} value={x} />
                ))}
            </datalist>
            <label className="inline">
              Nivel
              <NumberField
                value={c.level}
                min={1}
                max={20}
                onChange={(n) => set({ level: Math.min(20, Math.max(1, n)) })}
              />
            </label>
          </div>
          <div className="row gap wrap">
            {isGm ? (
              <label className="inline">
                Jugador
                <input
                  value={c.player}
                  onChange={(e) => set({ player: e.target.value })}
                  placeholder="(PNJ)"
                />
              </label>
            ) : (
              <span className="muted small">Jugador: {c.player || "DM"}</span>
            )}
            <label className="inline">
              Color
              <input
                type="color"
                value={c.color}
                onChange={(e) => set({ color: e.target.value })}
                disabled={!editable}
              />
            </label>
            <span className="muted small">
              {saved ? "✔ Guardado" : "Guardando…"}
            </span>
          </div>
        </div>
        <div className="sheet-actions">
          <button
            className="btn small"
            onClick={() => setWorkshop(true)}
            title="Armas, objetos, razas, clases, conjuros y rasgos propios de la campaña"
          >
            Taller
          </button>
          {editable && c.level < 20 && (
            <button
              className="btn small primary"
              onClick={() => setLeveling(true)}
            >
              Subir de nivel
            </button>
          )}
          {editable && (
            <button
              className="btn small"
              onClick={() =>
                dispatch({ type: "token/addCharacter", characterId: c.id })
              }
              disabled={onTable}
            >
              {onTable ? "Ya está en la mesa" : "Poner en la mesa"}
            </button>
          )}
          {editable && (
            <button
              className="btn small danger ghost"
              onClick={async () => {
                if (
                  (await ask(
                    `¿Eliminar a ${c.name}? Esta acción no se puede deshacer.`,
                    { confirm: "Eliminar", danger: true },
                  )) &&
                  (await dispatch({ type: "character/delete", id: c.id }))
                )
                  onDeleted();
              }}
            >
              Eliminar
            </button>
          )}
        </div>
      </div>

      <div className="mini-box">
        <Suspense fallback={<div className="mini-preview" />}>
          <MiniPreview race={c.race} className={c.className} look={c.look} />
        </Suspense>
        <div>
          <strong>
            {raceInfo(c.race)?.name ?? "Humano"} ·{" "}
            {classLevels(c)
              .map((x) => CLASS_BY_ID.get(x.name)!.name)
              .join(" / ") || "sin clase"}
          </strong>
          <p className="muted small">
            {classLevels(c).length
              ? "Lleva la ropa de su clase. Arrástrala para girarla."
              : "En ropa interior hasta que elijas una clase."}
          </p>
          <label className="check">
            <input
              type="checkbox"
              checked={c.mini !== false}
              disabled={!editable}
              onChange={(e) => set({ mini: e.target.checked })}
            />{" "}
            Usarla en el mapa 3D{c.imageUrl ? " en vez del retrato" : ""}
          </label>
          {editable && (
            <button className="btn small" onClick={() => setStyling(true)}>
              Personalizar mini
            </button>
          )}
        </div>
      </div>

      {(resourcesOf(character).length > 0 || editable) && (
        <div className="sheet-section">
          <div className="panel-head">
            <h4>Recursos y descansos</h4>
            <span className="spacer" />
            {editable && (
              <>
                <button
                  className="btn tiny"
                  title={`Recupera los recursos de descanso corto y gasta 1 dado de golpe si está herido. Quedan ${diceLeft}`}
                  onClick={() =>
                    dispatch({
                      type: "character/rest",
                      characterId: c.id,
                      kind: "corto",
                      dice:
                        character.hp < character.maxHp && diceLeft > 0 ? 1 : 0,
                    })
                  }
                >
                  Descanso corto
                </button>
                <button
                  className="btn tiny"
                  onClick={async () =>
                    (await ask(
                      `¿${c.name} termina un descanso largo? Recupera los PG, los espacios y los recursos.`,
                      { confirm: "Descansar" },
                    )) &&
                    dispatch({
                      type: "character/rest",
                      characterId: c.id,
                      kind: "largo",
                    })
                  }
                >
                  Descanso largo
                </button>
              </>
            )}
          </div>
          <Resources
            character={character}
            dispatch={dispatch}
            editable={editable}
          />
          <p className="muted small">
            Dados de golpe: {diceLeft} de {c.level}
            {dice.length ? ` (${dice.join(" + ")})` : ""}
          </p>
        </div>
      )}

      <div className="stat-row">
        <Stat label="CA">
          <NumberField value={c.ac} onChange={(n) => set({ ac: n })} />
        </Stat>
        <Stat label="PG">
          <div className="row">
            <NumberField
              value={c.hp}
              onChange={(n) => set({ hp: Math.max(0, Math.min(c.maxHp, n)) })}
            />
            <span className="slash">/</span>
            <NumberField
              value={c.maxHp}
              onChange={(n) => set({ maxHp: Math.max(1, n) })}
            />
          </div>
        </Stat>
        <Stat label="PG temp">
          <NumberField
            value={c.tempHp}
            onChange={(n) => set({ tempHp: Math.max(0, n) })}
          />
        </Stat>
        <Stat label="Velocidad (pies)">
          <NumberField value={c.speed} onChange={(n) => set({ speed: n })} />
        </Stat>
        <Stat label="Visión oscuridad">
          <NumberField
            value={c.darkvision ?? charDarkvision(c)}
            min={0}
            max={300}
            onChange={(n) => set({ darkvision: Math.max(0, n) })}
          />
        </Stat>
        <Stat label="Iniciativa">
          <button
            className="stat-roll"
            onClick={() => roll(`1d20${formatMod(mod("dex"))}`, "Iniciativa")}
          >
            {formatMod(mod("dex"))}
          </button>
        </Stat>
        <Stat label="Competencia">
          <span className="stat-static">{formatMod(prof)}</span>
        </Stat>
      </div>

      <div className="abilities">
        {ABILITIES.map((a) => {
          const saveProf = c.saveProficiencies.includes(a);
          const save = mod(a) + (saveProf ? prof : 0);
          return (
            <div key={a} className="ability" title={ABILITY_NAME[a]}>
              <span className="ab-label">{ABILITY_LABEL[a]}</span>
              <button
                className="ab-mod"
                onClick={() =>
                  roll(
                    `1d20${formatMod(mod(a))}`,
                    `Prueba de ${ABILITY_NAME[a]}`,
                  )
                }
                title="Tirar prueba"
              >
                {formatMod(mod(a))}
              </button>
              <NumberField
                value={c.abilities[a]}
                min={1}
                max={30}
                onChange={(n) => set({ abilities: { ...c.abilities, [a]: n } })}
              />
              <div className="ab-save">
                <input
                  type="checkbox"
                  checked={saveProf}
                  disabled={!editable}
                  title="Competencia en salvación"
                  onChange={(e) =>
                    set({
                      saveProficiencies: e.target.checked
                        ? [...c.saveProficiencies, a]
                        : c.saveProficiencies.filter((x) => x !== a),
                    })
                  }
                />
                <button
                  className="btn tiny ghost"
                  onClick={() =>
                    roll(
                      `1d20${formatMod(save)}`,
                      `Salvación de ${ABILITY_NAME[a]}`,
                    )
                  }
                >
                  Salv. {formatMod(save)}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="sheet-section">
        <h4>Habilidades</h4>
        <SkillEditor
          c={c}
          set={set}
          editable={editable}
          onRoll={(id) =>
            roll(
              `1d20${formatMod(skillBonus(c, id))}`,
              SKILLS.find((x) => x.id === id)!.name,
            )
          }
        />
      </div>

      <div className="sheet-section">
        <div className="panel-head">
          <h4>Ataques</h4>
          <label
            className="inline small"
            title="Ataques con cada acción de Atacar. 0 = según su clase y nivel"
          >
            Por acción
            <NumberField
              value={c.attacksPerAction ?? 0}
              min={0}
              max={8}
              onChange={(n) =>
                set({
                  attacksPerAction: Math.max(0, Math.min(8, n)) || undefined,
                })
              }
            />
            {!c.attacksPerAction && (
              <span className="muted">= {attacksPerAction(c, undefined)}</span>
            )}
          </label>
          <span className="spacer" />
          {editable && (
            <button
              className="btn tiny"
              onClick={() =>
                set({
                  attacks: [
                    ...c.attacks,
                    {
                      id: uid(),
                      name: "Espada larga",
                      toHit: mod("str") + prof,
                      damage: `1d8${mod("str") ? formatMod(mod("str")) : ""}`,
                      damageType: "cortante",
                    },
                  ],
                })
              }
            >
              Añadir ataque
            </button>
          )}
        </div>
        {c.attacks.length === 0 && <p className="muted small">Sin ataques.</p>}
        <table className="attacks">
          <tbody>
            {c.attacks.map((at, i) => {
              const upd = (patch: Partial<typeof at>) =>
                set({
                  attacks: c.attacks.map((x, j) =>
                    j === i ? { ...x, ...patch } : x,
                  ),
                });
              return (
                <tr key={at.id}>
                  <td>
                    <input
                      value={at.name}
                      onChange={(e) => upd({ name: e.target.value })}
                      readOnly={!editable}
                    />
                  </td>
                  <td className="narrow">
                    <NumberField
                      value={at.toHit}
                      onChange={(n) => upd({ toHit: n })}
                      title="Bonificador de ataque"
                    />
                  </td>
                  <td>
                    <input
                      value={at.damage}
                      onChange={(e) => upd({ damage: e.target.value })}
                      readOnly={!editable}
                      title="Daño"
                    />
                  </td>
                  <td>
                    <input
                      value={at.damageType}
                      onChange={(e) => upd({ damageType: e.target.value })}
                      readOnly={!editable}
                      placeholder="tipo"
                    />
                  </td>
                  <td className="narrow">
                    <NumberField
                      value={at.range ?? 5}
                      min={5}
                      max={1200}
                      onChange={(n) => upd({ range: n > 5 ? n : undefined })}
                      title="Alcance en pies (5 = cuerpo a cuerpo)"
                    />
                  </td>
                  <td className="actions">
                    <button
                      className="btn tiny"
                      onClick={() =>
                        roll(
                          `1d20${formatMod(at.toHit)}`,
                          `${at.name} — ataque`,
                        )
                      }
                    >
                      <Icon name="d20" size={14} /> {formatMod(at.toHit)}
                    </button>
                    <button
                      className="btn tiny"
                      onClick={() =>
                        roll(at.damage, `${at.name} — daño ${at.damageType}`)
                      }
                    >
                      Daño
                    </button>
                    <button
                      className="btn tiny"
                      title="Daño crítico"
                      onClick={() =>
                        roll(critDamage(at.damage), `${at.name} — CRÍTICO`)
                      }
                    >
                      Crítico
                    </button>
                    {editable && (
                      <button
                        className="btn tiny ghost"
                        onClick={() =>
                          set({ attacks: c.attacks.filter((_, j) => j !== i) })
                        }
                      >
                        ✕
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {(caster || editable) && (
        <details className="sheet-section" open={caster}>
          <summary>
            <h4>Conjuros</h4>
          </summary>
          <SlotEditor c={c} set={set} editable={editable} />
          <SpellBook
            character={c}
            editable={editable}
            onChange={(spells) =>
              set({
                spells,
                spellAbility:
                  c.spellAbility ??
                  CLASS_BY_ID.get(classLevels(c)[0]?.name ?? "")
                    ?.spellAbility ??
                  "int",
              })
            }
          />
        </details>
      )}

      <div className="sheet-section">
        <h4>Rasgos</h4>
        <FeatureEditor c={c} set={set} editable={editable} />
      </div>

      <div className="sheet-section">
        <h4>Inventario</h4>
        <Inventory
          c={c}
          state={state}
          set={set}
          editable={editable}
          dispatch={dispatch}
        />
      </div>

      <div className="sheet-section">
        <h4>Notas</h4>
        <textarea
          rows={6}
          value={c.notes}
          onChange={(e) => set({ notes: e.target.value })}
          readOnly={!editable}
          placeholder="Trasfondo, recordatorios…"
        />
      </div>
      {leveling &&
        createPortal(
          <LevelUp c={c} onApply={set} onClose={() => setLeveling(false)} />,
          document.body,
        )}
      {styling &&
        createPortal(
          <Suspense fallback={null}>
            <LookEditor
              c={c}
              campaignId={campaignId}
              onClose={() => setStyling(false)}
              onSave={(look) => {
                set({ look });
                setStyling(false);
              }}
            />
          </Suspense>,
          document.body,
        )}
      {workshop &&
        createPortal(
          <Suspense fallback={null}>
            <Workshop
              state={state}
              dispatch={dispatch}
              target={editable ? { c, set } : undefined}
              onClose={() => setWorkshop(false)}
            />
          </Suspense>,
          document.body,
        )}
    </div>
  );
}

function Stat({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      {children}
    </div>
  );
}
