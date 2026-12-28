import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { CampaignView, Character } from "../../shared/types.ts";
import {
defaultAbilities,TOKEN_COLORS
} from "../../shared/rules.ts";
import type { Dispatch } from "../lib/useCampaign.ts";
import { createPortal } from "react-dom";
import { Avatar, classIcon } from "./ui.tsx";
import { startTokenDrag } from "../lib/tokenDrag.ts";
import ImportWizard, { type Paste } from "./ImportWizard.tsx";
import OtherCampaigns from "./OtherCampaigns.tsx";
import CharacterSheet from "./CharacterSheet.tsx";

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
