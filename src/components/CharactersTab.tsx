import { useEffect, useRef, useState } from 'react';
import type { Ability, CampaignView, Character } from '../../shared/types.ts';
import { ABILITIES } from '../../shared/types.ts';
import { ABILITY_LABEL, ABILITY_NAME, abilityMod, defaultAbilities, proficiencyBonus, TOKEN_COLORS } from '../../shared/rules.ts';
import { critDamage, formatMod } from '../../shared/dice.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { uploadImage } from '../lib/useCampaign.ts';
import { uid } from '../lib/session.ts';
import { Avatar, classIcon, Icon, NumberField } from './ui.tsx';
import { ask, notify } from '../lib/dialogs.tsx';
import { isPrivateRoll } from '../lib/rollPrefs.ts';

const CLASSES = ['Bárbaro', 'Bardo', 'Brujo', 'Clérigo', 'Druida', 'Explorador', 'Guerrero', 'Hechicero', 'Mago', 'Monje', 'Paladín', 'Pícaro'];

function blank(player: string, n: number): Character {
  return {
    id: '', name: 'Nuevo personaje', player, race: 'Humano', className: 'Guerrero', level: 1, ac: 12, maxHp: 10, hp: 10, tempHp: 0,
    speed: 30, abilities: defaultAbilities(), saveProficiencies: [], attacks: [], color: TOKEN_COLORS[n % TOKEN_COLORS.length],
    imageUrl: '', notes: '', updatedAt: 0,
  };
}

export default function CharactersTab({ state, dispatch, campaignId }: { state: CampaignView; dispatch: Dispatch; campaignId: string }) {
  const [selectedId, setSelectedId] = useState<string | null>(state.characters[0]?.id ?? null);
  const isGm = state.me.isGm;
  const selected = state.characters.find((c) => c.id === selectedId) ?? null;

  const create = async () => {
    // El servidor asigna el id; seleccionamos el personaje nuevo cuando llegue el estado
    pendingSelect.current = new Set(state.characters.map((c) => c.id));
    if (!(await dispatch({ type: 'character/upsert', character: blank(isGm ? '' : state.me.name, state.characters.length) })))
      pendingSelect.current = null;
  };
  const pendingSelect = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (pendingSelect.current) {
      const nuevo = state.characters.find((c) => !pendingSelect.current!.has(c.id));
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
          <button className="btn small primary" onClick={create}>
            Nuevo personaje
          </button>
        </div>
        {state.characters.length === 0 && <p className="muted small empty">Todavía no hay personajes. ¡Crea el primero!</p>}
        {state.characters.map((c) => (
          <button key={c.id} className={`list-item ${c.id === selectedId ? 'active' : ''}`} onClick={() => setSelectedId(c.id)}>
            <Avatar name={c.name} color={c.color} imageUrl={c.imageUrl} icon={classIcon(c.className)} size={40} />
            <div>
              <strong>{c.name}</strong>
              <div className="muted small">
                {c.race} · {c.className} {c.level}
                {c.player ? ` · ${c.player}` : ' · PNJ'}
              </div>
            </div>
            <span className="hp-mini">
              {c.hp}/{c.maxHp}
            </span>
          </button>
        ))}
      </aside>
      <section className="detail-pane">
        {selected ? (
          <CharacterSheet key={selected.id} character={selected} state={state} dispatch={dispatch} campaignId={campaignId} onDeleted={() => setSelectedId(null)} />
        ) : (
          <div className="empty-detail muted">Selecciona o crea un personaje.</div>
        )}
      </section>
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
  const editable = isGm || character.player.toLowerCase() === state.me.name.toLowerCase();
  const [c, setC] = useState(character);
  const [saved, setSaved] = useState(true);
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
      await dispatch({ type: 'character/upsert', character: next });
      dirty.current = false;
      setSaved(true);
    }, 700);
  };

  const prof = proficiencyBonus(c.level);
  const mod = (a: Ability) => abilityMod(c.abilities[a]);
  const roll = (expression: string, label: string) => dispatch({ type: 'chat/roll', expression, label: `${c.name}: ${label}`, whisper: isPrivateRoll() });
  const onTable = state.tokens.some((t) => t.kind === 'pc' && t.refId === c.id);

  const onPortrait = async (f?: File) => {
    if (!f) return;
    try {
      set({ imageUrl: await uploadImage(campaignId, f) });
    } catch (e) {
      notify((e as Error).message);
    }
  };

  return (
    <div className={`sheet ${editable ? '' : 'readonly'}`}>
      <div className="sheet-head">
        <label className="portrait" title={editable ? 'Cambiar retrato' : ''}>
          <Avatar name={c.name} color={c.color} imageUrl={c.imageUrl} icon={classIcon(c.className)} size={92} />
          {editable && <input type="file" accept="image/*" hidden onChange={(e) => onPortrait(e.target.files?.[0])} />}
        </label>
        <div className="sheet-title">
          <input className="name-input" value={c.name} onChange={(e) => set({ name: e.target.value })} readOnly={!editable} />
          <div className="row gap wrap">
            <input value={c.race} onChange={(e) => set({ race: e.target.value })} placeholder="Raza / especie" readOnly={!editable} />
            <input list="classes" value={c.className} onChange={(e) => set({ className: e.target.value })} placeholder="Clase" readOnly={!editable} />
            <datalist id="classes">
              {CLASSES.map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
            <label className="inline">
              Nivel
              <NumberField value={c.level} min={1} max={20} onChange={(n) => set({ level: Math.min(20, Math.max(1, n)) })} />
            </label>
          </div>
          <div className="row gap wrap">
            {isGm ? (
              <label className="inline">
                Jugador
                <input value={c.player} onChange={(e) => set({ player: e.target.value })} placeholder="(PNJ)" />
              </label>
            ) : (
              <span className="muted small">Jugador: {c.player || 'DM'}</span>
            )}
            <label className="inline">
              Color
              <input type="color" value={c.color} onChange={(e) => set({ color: e.target.value })} disabled={!editable} />
            </label>
            <span className="muted small">{saved ? '✔ Guardado' : 'Guardando…'}</span>
          </div>
        </div>
        <div className="sheet-actions">
          {editable && (
            <button className="btn small" onClick={() => dispatch({ type: 'token/addCharacter', characterId: c.id })} disabled={onTable}>
              {onTable ? 'Ya está en la mesa' : 'Poner en la mesa'}
            </button>
          )}
          {editable && (
            <button
              className="btn small danger ghost"
              onClick={async () => {
                if ((await ask(`¿Eliminar a ${c.name}? Esta acción no se puede deshacer.`, { confirm: 'Eliminar', danger: true })) && (await dispatch({ type: 'character/delete', id: c.id }))) onDeleted();
              }}
            >
              Eliminar
            </button>
          )}
        </div>
      </div>

      <div className="stat-row">
        <Stat label="CA">
          <NumberField value={c.ac} onChange={(n) => set({ ac: n })} />
        </Stat>
        <Stat label="PG">
          <div className="row">
            <NumberField value={c.hp} onChange={(n) => set({ hp: Math.max(0, Math.min(c.maxHp, n)) })} />
            <span className="slash">/</span>
            <NumberField value={c.maxHp} onChange={(n) => set({ maxHp: Math.max(1, n) })} />
          </div>
        </Stat>
        <Stat label="PG temp">
          <NumberField value={c.tempHp} onChange={(n) => set({ tempHp: Math.max(0, n) })} />
        </Stat>
        <Stat label="Velocidad (pies)">
          <NumberField value={c.speed} onChange={(n) => set({ speed: n })} />
        </Stat>
        <Stat label="Iniciativa">
          <button className="stat-roll" onClick={() => roll(`1d20${formatMod(mod('dex'))}`, 'Iniciativa')}>
            {formatMod(mod('dex'))}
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
              <button className="ab-mod" onClick={() => roll(`1d20${formatMod(mod(a))}`, `Prueba de ${ABILITY_NAME[a]}`)} title="Tirar prueba">
                {formatMod(mod(a))}
              </button>
              <NumberField value={c.abilities[a]} min={1} max={30} onChange={(n) => set({ abilities: { ...c.abilities, [a]: n } })} />
              <div className="ab-save">
                <input
                  type="checkbox"
                  checked={saveProf}
                  disabled={!editable}
                  title="Competencia en salvación"
                  onChange={(e) =>
                    set({ saveProficiencies: e.target.checked ? [...c.saveProficiencies, a] : c.saveProficiencies.filter((x) => x !== a) })
                  }
                />
                <button className="btn tiny ghost" onClick={() => roll(`1d20${formatMod(save)}`, `Salvación de ${ABILITY_NAME[a]}`)}>
                  Salv. {formatMod(save)}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="sheet-section">
        <div className="panel-head">
          <h4>Ataques</h4>
          <span className="spacer" />
          {editable && (
            <button
              className="btn tiny"
              onClick={() =>
                set({ attacks: [...c.attacks, { id: uid(), name: 'Espada larga', toHit: mod('str') + prof, damage: `1d8${mod('str') ? formatMod(mod('str')) : ''}`, damageType: 'cortante' }] })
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
              const upd = (patch: Partial<typeof at>) => set({ attacks: c.attacks.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
              return (
                <tr key={at.id}>
                  <td>
                    <input value={at.name} onChange={(e) => upd({ name: e.target.value })} readOnly={!editable} />
                  </td>
                  <td className="narrow">
                    <NumberField value={at.toHit} onChange={(n) => upd({ toHit: n })} title="Bonificador de ataque" />
                  </td>
                  <td>
                    <input value={at.damage} onChange={(e) => upd({ damage: e.target.value })} readOnly={!editable} title="Daño" />
                  </td>
                  <td>
                    <input value={at.damageType} onChange={(e) => upd({ damageType: e.target.value })} readOnly={!editable} placeholder="tipo" />
                  </td>
                  <td className="actions">
                    <button className="btn tiny" onClick={() => roll(`1d20${formatMod(at.toHit)}`, `${at.name} — ataque`)}>
                      <Icon name="d20" size={14} /> {formatMod(at.toHit)}
                    </button>
                    <button className="btn tiny" onClick={() => roll(at.damage, `${at.name} — daño ${at.damageType}`)}>
                      Daño
                    </button>
                    <button className="btn tiny" title="Daño crítico" onClick={() => roll(critDamage(at.damage), `${at.name} — CRÍTICO`)}>
                      Crítico
                    </button>
                    {editable && (
                      <button className="btn tiny ghost" onClick={() => set({ attacks: c.attacks.filter((_, j) => j !== i) })}>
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

      <div className="sheet-section">
        <h4>Notas, rasgos y equipo</h4>
        <textarea rows={8} value={c.notes} onChange={(e) => set({ notes: e.target.value })} readOnly={!editable} placeholder="Rasgos de clase, conjuros, inventario, trasfondo…" />
      </div>
    </div>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      {children}
    </div>
  );
}
