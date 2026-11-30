import { useState } from 'react';
import type { Ability, CampaignView, Character, Monster, Token } from '../../shared/types.ts';
import { ABILITIES } from '../../shared/types.ts';
import { ABILITY_LABEL, ABILITY_NAME, abilityMod, proficiencyBonus } from '../../shared/rules.ts';
import { SRD_MONSTERS } from '../../shared/srd.ts';
import { critDamage, formatMod } from '../../shared/dice.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { Avatar, classIcon, Icon, monsterIcon } from './ui.tsx';
import { canControl } from './TokenCard.tsx';
import { usePrivateRoll } from '../lib/rollPrefs.ts';

type Mode = 'normal' | 'ventaja' | 'desventaja';
const MODE_KEY = 'forjamesa.modoTirada';
const readMode = (): Mode => {
  try {
    const v = localStorage.getItem(MODE_KEY);
    return v === 'ventaja' || v === 'desventaja' ? v : 'normal';
  } catch {
    return 'normal';
  }
};

/** Barra de acciones rápidas: tiradas del personaje o criatura activa sin salir del tablero. */
export default function QuickBar({ state, dispatch, selected }: { state: CampaignView; dispatch: Dispatch; selected: string | null }) {
  const [mode, setModeState] = useState<Mode>(readMode);
  const priv = usePrivateRoll();
  const [checks, setChecks] = useState<'prueba' | 'salvacion'>('prueba');
  const [collapsed, setCollapsed] = useState(false);
  const [pickedChar, setPickedChar] = useState<string | null>(null);
  const isGm = state.me.isGm;
  const me = state.me.name.toLowerCase();

  const setMode = (m: Mode) => {
    const next = mode === m ? 'normal' : m;
    setModeState(next);
    try {
      localStorage.setItem(MODE_KEY, next);
    } catch {
      /* sin almacenamiento */
    }
  };

  // ¿De quién son las acciones? Ficha seleccionada que controlo, o mi personaje.
  const selToken = state.tokens.find((t) => t.id === selected && canControl(state, t));
  const myChars = state.characters.filter((c) => c.player.toLowerCase() === me);
  let character: Character | undefined;
  let monster: Monster | undefined;
  let token: Token | undefined = selToken;
  if (selToken?.kind === 'pc') character = state.characters.find((c) => c.id === selToken.refId);
  else if (selToken?.kind === 'monster') monster = [...SRD_MONSTERS, ...state.monsters].find((m) => m.id === selToken.refId);
  if (!selToken && !isGm) {
    character = myChars.find((c) => c.id === pickedChar) ?? myChars[0];
    token = state.tokens.find((t) => t.kind === 'pc' && t.refId === character?.id);
  }

  if (!character && !monster) {
    if (isGm) return null;
    return (
      <div className="quickbar sheet-paper empty-bar">
        <span className="muted">Crea tu personaje en la pestaña Personajes para tener aquí sus tiradas.</span>
      </div>
    );
  }

  const name = character?.name ?? token?.name ?? monster!.name;
  const whisper = priv || (isGm && !!token?.hidden);
  const d20 = (mod: number) => (mode === 'ventaja' ? '2d20kh1' : mode === 'desventaja' ? '2d20kl1' : '1d20') + formatMod(mod);
  const modeLabel = mode === 'normal' ? '' : ` (${mode})`;
  const roll = (expression: string, label: string) => dispatch({ type: 'chat/roll', expression, label: `${name}: ${label}`, whisper });

  const rollInitiative = () => {
    if (token?.inCombat && token.initiative === null) dispatch({ type: 'combat/rollInitiative', which: 'all' });
    else if (character) roll(d20(abilityMod(character.abilities.dex)), `Iniciativa${modeLabel}`);
  };

  const abilityRoll = (a: Ability) => {
    const scores = character?.abilities ?? monster!.abilities;
    let mod = abilityMod(scores[a]);
    if (checks === 'salvacion' && character?.saveProficiencies.includes(a)) mod += proficiencyBonus(character.level);
    roll(d20(mod), `${checks === 'salvacion' ? 'Salvación' : 'Prueba'} de ${ABILITY_NAME[a]}${modeLabel}`);
  };

  if (collapsed) {
    return (
      <button className="quickbar-tab sheet-paper" onClick={() => setCollapsed(false)}>
        <Icon name="d20" size={16} /> Acciones de {name}
      </button>
    );
  }

  return (
    <div className="quickbar sheet-paper" role="toolbar" aria-label={`Acciones rápidas de ${name}`}>
      <div className="qb-who">
        <Avatar
          name={name}
          color={character?.color ?? token?.color ?? '#9b2a20'}
          imageUrl={character?.imageUrl}
          icon={character ? classIcon(character.className) : monsterIcon(monster?.id)}
          size={34}
        />
        {!selToken && myChars.length > 1 ? (
          <select value={character?.id} onChange={(e) => setPickedChar(e.target.value)} aria-label="Personaje">
            {myChars.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        ) : (
          <strong>{name}</strong>
        )}
      </div>

      <div className="qb-mode" role="group" aria-label="Modo de tirada de d20">
        <button className={mode === 'ventaja' ? 'on' : ''} onClick={() => setMode('ventaja')} aria-pressed={mode === 'ventaja'} title="Ventaja: tira 2d20 y usa el mayor">
          Ventaja
        </button>
        <button className={mode === 'desventaja' ? 'on' : ''} onClick={() => setMode('desventaja')} aria-pressed={mode === 'desventaja'} title="Desventaja: tira 2d20 y usa el menor">
          Desventaja
        </button>
      </div>

      <div className="qb-group">
        {character && (
          <button className="qb-btn" onClick={rollInitiative}>
            Iniciativa <b>{formatMod(abilityMod(character.abilities.dex))}</b>
          </button>
        )}
        {character?.attacks.map((a) => (
          <span key={a.id} className="qb-attack">
            <button className="qb-btn" onClick={() => roll(d20(a.toHit), `${a.name} — ataque${modeLabel}`)} title={`Tirar ataque con ${a.name}`}>
              {a.name} <b>{formatMod(a.toHit)}</b>
            </button>
            <button className="qb-btn sub" onClick={() => roll(a.damage, `${a.name} — daño ${a.damageType}`)} title={`Daño: ${a.damage}`}>
              {a.damage}
            </button>
            <button className="qb-btn sub" onClick={() => roll(critDamage(a.damage), `${a.name} — daño crítico`)} title="Daño crítico (dados dobles)">
              Crít.
            </button>
          </span>
        ))}
        {monster?.actions.map((a) => (
          <span key={a.name} className="qb-attack">
            {a.toHit !== undefined && (
              <button className="qb-btn" onClick={() => roll(d20(a.toHit!), `${a.name} — ataque${modeLabel}`)} title={a.text}>
                {a.name} <b>{formatMod(a.toHit)}</b>
              </button>
            )}
            {a.damage && (
              <button className={`qb-btn ${a.toHit !== undefined ? 'sub' : ''}`} onClick={() => roll(a.damage!, `${a.name} — daño`)} title={a.text}>
                {a.toHit === undefined && `${a.name} `}
                {a.damage}
              </button>
            )}
          </span>
        ))}
      </div>

      <div className="qb-group qb-abilities">
        <button className="qb-switch" onClick={() => setChecks(checks === 'prueba' ? 'salvacion' : 'prueba')} title="Cambiar entre pruebas y salvaciones">
          {checks === 'prueba' ? 'Pruebas' : 'Salvaciones'}
        </button>
        {ABILITIES.map((a) => (
          <button key={a} className="qb-btn ab" onClick={() => abilityRoll(a)} title={`${checks === 'prueba' ? 'Prueba' : 'Salvación'} de ${ABILITY_NAME[a]}`}>
            {ABILITY_LABEL[a]}
          </button>
        ))}
      </div>

      <button className="btn ghost tiny qb-close" onClick={() => setCollapsed(true)} aria-label="Minimizar barra de acciones">
        ▾
      </button>
    </div>
  );
}
