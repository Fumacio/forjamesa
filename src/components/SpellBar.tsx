import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CampaignView, Character, RollMode, Token } from '../../shared/types.ts';
import { ABILITY_LABEL } from '../../shared/rules.ts';
import { formatMod } from '../../shared/dice.ts';
import { areaOf, AREA_LABEL } from '../../shared/areas.ts';
import { maxTargets, PROMPTED, spellAttack, spellDc, spellDice, type Spell } from '../../shared/spells.ts';
import { attackEdge, limited, whyNot, type Cost } from '../../shared/turns.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { Card } from './ActionPanels.tsx';
import AimPanel from './AimPanel.tsx';
import SpellBook, { knownSpells } from './SpellBook.tsx';
import { Modal } from './ui.tsx';
import SpellGlyph from './SpellGlyph.tsx';

const costOf = (s: Spell): Cost => (s.time === 'Adicional' ? 'adicional' : s.time === 'Reacción' ? 'reaccion' : 'accion');

/** Lo que hace el conjuro en una línea: daño o curación, cómo acierta y a qué distancia. */
function factsOf(s: Spell, slot: number, ch: Character): string[] {
  const dice = spellDice(s, slot, ch);
  const area = areaOf(s);
  return [
    dice && (s.heal ? `cura ${dice}` : `${dice} ${s.damageType ?? ''}`.trim()),
    s.temp && `${s.temp} PG temporales`,
    s.attack && `ataque ${formatMod(spellAttack(ch))}`,
    s.save && `${ABILITY_LABEL[s.save]} CD ${spellDc(ch)}`,
    s.zone?.follow ? `aura de ${area?.feet ?? s.radius} pies` : area && !s.summon && !s.teleport ? `${AREA_LABEL[area.shape]} ${area.feet} pies` : s.target === 'self' ? 'sobre vos' : `${s.range} pies`,
    s.concentration && 'concentración',
  ].filter(Boolean) as string[];
}

/** Conjuros preparados del personaje activo, por nivel, con los espacios que quedan. */
export default function SpellBar({ state, dispatch, character, token, mode, whisper }: {
  state: CampaignView;
  dispatch: Dispatch;
  character: Character;
  token: Token | undefined;
  mode: RollMode;
  whisper: boolean;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [level, setLevel] = useState(-1);
  const [book, setBook] = useState(false);
  useEffect(() => setOpenId(null), [character.id]);

  const known = knownSpells(character);
  const own = !character.fixed; // los monstruos lanzan lo de su bloque, sin libro
  if (!known.length) return <p className="muted small">Sin conjuros. Agrégalos desde la ficha.</p>;

  const max = (lv: number) => character.slots?.[lv - 1] ?? 0;
  const left = (lv: number) => max(lv) - (character.slotsUsed?.[lv - 1] ?? 0);
  const ready = known.filter((k) => k.ready);
  const levels = Array.from({ length: 10 }, (_, i) => i).filter((lv) => (lv > 0 && max(lv) > 0) || ready.some((k) => k.spell.level === lv));
  const uses = (s: Spell, id = s.id) => character.daily?.[id];
  const slotsFor = (s: Spell) => (uses(s) !== undefined ? (uses(s) ? [s.level] : []) : s.level === 0 ? [0] : levels.filter((lv) => lv >= s.level && left(lv) > 0));
  const open = ready.find((k) => k.spell.id === openId);
  const tab = levels.includes(level) ? level : (levels.find((lv) => ready.some((k) => k.spell.level === lv)) ?? levels[0]);
  const here = ready.filter((k) => k.spell.level === tab);
  const resting = known.length - ready.length;
  const why = (s: Spell) =>
    token && limited(state, token) && PROMPTED.includes(s.id) ? 'Reacción: la mesa te la ofrece sola cuando toca' : token && limited(state, token) && s.time === '1 minuto' ? 'Tarda 1 minuto: fuera de combate' : (slotsFor(s).length ? (token ? whyNot(state, token, costOf(s)) : null) : uses(s) !== undefined ? 'Sin usos por hoy' : 'No quedan espacios');

  if (open)
    return (
      <SpellCast
        key={open.spell.id}
        spell={open.spell}
        note={open.entry.note}
        slots={slotsFor(open.spell)}
        why={why(open.spell)}
        {...{ state, character, token, mode }}
        onBack={() => setOpenId(null)}
        onCast={async (slot, targets, at, pick) => {
          if (await dispatch({ type: 'spell/cast', characterId: character.id, tokenId: own ? undefined : token?.id, pick, spellId: open.spell.id, slot, targets, at, mode, whisper })) setOpenId(null);
        }}
      />
    );

  return (
    <>
      <div className="qb-levels" role="group" aria-label="Nivel de los conjuros">
        {levels.map((lv) => (
          <span key={lv} className={`qb-lv ${tab === lv ? 'on' : ''}`}>
            <button className="qb-lv-name" aria-pressed={tab === lv} onClick={() => setLevel(lv)}>
              {lv === 0 ? 'Trucos' : `Nivel ${lv}`}
            </button>
            {lv > 0 && (
              <span className="qb-pips" role="group" aria-label={`Espacios de nivel ${lv}: quedan ${left(lv)} de ${max(lv)}`}>
                {Array.from({ length: max(lv) }, (_, i) => (
                  <button
                    key={i}
                    disabled={!own}
                    className={i < left(lv) ? 'on' : ''}
                    title={i < left(lv) ? 'Espacio disponible (clic para gastarlo)' : 'Espacio gastado (clic para recuperarlo)'}
                    aria-label={`Espacio ${i + 1} de nivel ${lv}, ${i < left(lv) ? 'disponible' : 'gastado'}`}
                    onClick={() => dispatch({ type: 'spell/slot', characterId: character.id, level: lv, used: max(lv) - (i < left(lv) ? i : i + 1) })}
                  />
                ))}
              </span>
            )}
          </span>
        ))}
        <span className="spacer" />
        {own && (
          <button className="btn tiny ghost" onClick={() => setBook(true)}>
            Libro{resting > 0 ? ` (${resting} sin preparar)` : ''}
          </button>
        )}
      </div>
      <div className="act-grid">
        {here.map(({ spell: s, entry }) => (
          <Card key={s.id} cost={costOf(s)} title={s.name} badge={uses(s) !== undefined ? (uses(s)! < 0 ? 'a voluntad' : `${uses(s)} hoy`) : entry.always && own ? '★' : undefined} icon={<SpellGlyph spell={s} />} detail={factsOf(s, s.level, character).join(' · ')} off={why(s)} color={s.color} onClick={() => setOpenId(s.id)} />
        ))}
        {!here.length && <p className="muted small">Ningún conjuro preparado de este nivel: prepáralos desde el libro. Los espacios sirven para lanzar más fuerte los de nivel inferior.</p>}
      </div>
      {book &&
        createPortal(
          <Modal title={`Conjuros de ${character.name}`} onClose={() => setBook(false)} wide>
            <SpellBook
              character={character}
              editable
              onChange={(spells) => dispatch({ type: 'character/upsert', character: { ...character, spells } })}
              onCast={(id) => {
                setBook(false);
                setOpenId(id);
              }}
            />
          </Modal>,
          document.body,
        )}
    </>
  );
}

function SpellCast({ spell: s, note, slots, why, state, character, token, mode, onBack, onCast }: {
  spell: Spell;
  note?: string;
  slots: number[];
  why: string | null;
  state: CampaignView;
  character: Character;
  token: Token | undefined;
  mode: RollMode;
  onBack: () => void;
  onCast: (slot: number, targets: string[], at?: { x: number; y: number }, pick?: number) => Promise<void>;
}) {
  const [pick, setSlot] = useState(slots[0] ?? s.level);
  const slot = slots.includes(pick) ? pick : (slots[0] ?? s.level);
  const [area] = useState(() => areaOf(s));
  const [option, setOption] = useState(0);
  const aura = !!s.zone?.follow && !!token;
  const cuts = s.concentration && token ? state.effects?.find((e) => e.caster === token.id && e.conc) : undefined;
  return (
    <AimPanel
      {...{ state, token, why, onBack, area }}
      title={s.name}
      facts={[...factsOf(s, slot, character), mode !== 'normal' && s.attack && mode].filter(Boolean).join(' · ')}
      text={
        <>
          {s.text}
          {note && <span className="muted"> * {note}</span>}
          {cuts && <b className="cast-warn"> Vas a perder la concentración en {cuts.name}.</b>}
        </>
      }
      max={s.range}
      aura={aura}
      spot={!!s.summon || !!s.teleport}
      limit={s.target === 'self' && !area ? 0 : maxTargets(s, slot)}
      friendly={s.fx === 'aura' && !s.save}
      self
      verb="Lanzar"
      hint={(t) => {
        if (!s.attack || !token) return null;
        const e = attackEdge(state, token, t, s.range);
        return !e.adv.length === !e.dis.length ? null : e.adv.length ? { text: `ventaja: ${e.adv[0]}`, good: true } : { text: `desventaja: ${e.dis[0]}` };
      }}
      onGo={(targets, at) => onCast(slot, targets, at, s.summon ? option : undefined)}
    >
      {s.summon && s.summon.length > 1 && (
        <select className="aim-pick" value={option} onChange={(e) => setOption(Number(e.target.value))} aria-label="Qué invocar">
          {s.summon.map((o, i) => (
            <option key={o.monster + o.n} value={i}>
              {o.label}
            </option>
          ))}
        </select>
      )}
      {slots.length > 1 && (
        <span className="qb-cost" role="group" aria-label="Nivel del espacio">
          {slots.map((l) => (
            <button key={l} className={slot === l ? 'on' : ''} aria-pressed={slot === l} onClick={() => setSlot(l)} title={`Gastar un espacio de nivel ${l}`}>
              Nv. {l}
            </button>
          ))}
        </span>
      )}
    </AimPanel>
  );
}
