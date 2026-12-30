import { useEffect, useState } from 'react';
import type { Ability, CampaignView, Character, RollMode, Token } from '../../shared/types.ts';
import { ABILITIES } from '../../shared/types.ts';
import { ABILITY_LABEL, ABILITY_NAME, abilityMod, proficiencyBonus, skillBonus, SKILLS } from '../../shared/rules.ts';
import { formatMod } from '../../shared/dice.ts';
import { attacksOf, BASIC_ACTIONS, characterOf, limited, monsterOf, movementLeft, whyNot, whyNotAttack } from '../../shared/turns.ts';
import { casterOf } from '../../shared/casters.ts';
import { isMultiattack } from '../../shared/monsterActions.ts';
import { featuresOf } from '../../shared/features.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { setOutcome, useOutcome } from '../lib/aim.ts';
import { Avatar, classIcon, HpBar, Icon, monsterIcon } from './ui.tsx';
import { canControl } from './TokenCard.tsx';
import { EffectAim, EffectBar, effectsOf } from './EffectBar.tsx';
import SpellBar from './SpellBar.tsx';
import TurnTrack, { Resources } from './TurnTrack.tsx';
import { ActCard, ActPanel, AttackPanel, AttackTab, Favs, FeatureTab, needsTarget, type BasicAct } from './ActionPanels.tsx';
import FavTab from './FavTab.tsx';
import { usePrivateRoll } from '../lib/rollPrefs.ts';

const read = (key: string, ok: string[], fallback: string) => {
  try {
    const v = localStorage.getItem(key);
    return v && ok.includes(v) ? v : fallback;
  } catch {
    return fallback;
  }
};
const save = (key: string, v: string) => {
  try {
    localStorage.setItem(key, v);
  } catch {
    /* sin almacenamiento */
  }
};
const REACTION_NAME: Record<string, string> = { oportunidad: 'ataque de oportunidad', defensa: 'defensa', contrahechizo: 'contrahechizo', respuesta: 'responder al daño', absorber: 'absorber elementos', centinela: 'Centinela', palabras: 'palabras cortantes', legendaria: 'resistencia legendaria', genio: 'destello de genio', despejamentes: 'Despejamentes' };
const MODE_KEY = 'forjamesa.modoTirada';
const TAB_KEY = 'forjamesa.barra';
type Tab = 'favoritos' | 'atacar' | 'conjuros' | 'rasgos' | 'mas' | 'pruebas';

/** Barra de acciones: qué puede hacer la ficha activa y qué le queda del turno. */
export default function QuickBar({ state, dispatch, selected, onFocus }: { state: CampaignView; dispatch: Dispatch; selected: string | null; onFocus: (id: string) => void }) {
  const [mode, setModeState] = useState(() => read(MODE_KEY, ['ventaja', 'desventaja'], 'normal') as RollMode);
  const [tab, setTabState] = useState(() => read(TAB_KEY, ['favoritos', 'conjuros', 'rasgos', 'mas', 'pruebas'], 'atacar') as Tab);
  const priv = usePrivateRoll();
  const [checks, setChecks] = useState<'prueba' | 'salvacion'>('prueba');
  const [collapsed, setCollapsed] = useState(false);
  const [pickedChar, setPickedChar] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [aimFx, setAimFx] = useState<string | null>(null);
  const outcome = useOutcome();
  useEffect(() => setOutcome(null), [state.combat.turnTokenId]); // lo de otro turno ya no interesa
  const isGm = state.me.isGm;
  const me = state.me.name.toLowerCase();

  const setMode = (m: RollMode) => {
    setModeState(m);
    save(MODE_KEY, m);
  };
  const setTab = (t: Tab) => {
    setTabState(t);
    setOpenId(null);
    save(TAB_KEY, t);
  };

  // ¿De quién son las acciones? Ficha seleccionada que controlo, o mi personaje.
  // Sin nada seleccionado, el DM ve las de quien tiene el turno.
  const turnId = isGm && state.combat.active ? state.combat.turnTokenId : null;
  const controlled = (id: string | null) => (id ? state.tokens.find((t) => t.id === id && !t.prop && canControl(state, t)) : undefined);
  const selToken = controlled(selected) ?? controlled(turnId);
  const myChars = state.characters.filter((c) => c.player.toLowerCase() === me);
  let token: Token | undefined = selToken;
  let character: Character | undefined = selToken && characterOf(state, selToken);
  const monster = selToken && monsterOf(state, selToken);
  if (!selToken && !isGm) {
    character = myChars.find((c) => c.id === pickedChar) ?? myChars[0];
    token = state.tokens.find((t) => t.kind === 'pc' && t.refId === character?.id);
  }
  useEffect(() => {
    setOpenId(null);
    setAimFx(null);
  }, [token?.id, character?.id]);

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
  const abilityBonus = (a: Ability) => {
    const base = abilityMod((character?.abilities ?? monster!.abilities)[a]);
    if (checks === 'prueba') return base;
    if (character) return base + (character.saveProficiencies.includes(a) ? proficiencyBonus(character.level) : 0);
    return monster!.saves?.[a] ?? base;
  };

  if (collapsed) {
    return (
      <button className="quickbar-tab sheet-paper" onClick={() => setCollapsed(false)}>
        <Icon name="d20" size={16} /> Acciones de {name}
      </button>
    );
  }

  // Un personaje que no está en el mapa puede tirar, pero no gastar turno
  const stand: Token = token ?? ({ id: '', kind: 'pc', refId: character!.id, name, x: 0, y: 0, size: 1, onMap: false, inCombat: false, conditions: [], hp: character!.hp, maxHp: character!.maxHp } as unknown as Token);
  const attacks = attacksOf(state, stand);
  const features = character ? featuresOf(character) : [];
  const acts: BasicAct[] = [
    ...(stand.conditions.includes('Derribado') ? [{ id: 'levantarse', name: 'Levantarse', text: 'Cuesta la mitad de tu velocidad.' }] : []),
    ...(monster?.actions.filter((a) => a.toHit === undefined && !isMultiattack(a)).map((a) => ({ id: `m:${a.name}`, name: a.name, text: a.text })) ?? []),
    ...BASIC_ACTIONS.filter((a) => a.id !== 'zafarse' || stand.conditions.some((x) => x === 'Apresado' || x === 'Agarrado')),
  ];
  const book = character ?? (token && casterOf(state, token));
  const aimed = effectsOf(state, token).find((e) => e.id === aimFx);
  const tabs: [Tab, string][] = [
    ...(character ? ([['favoritos', 'Favoritos']] as [Tab, string][]) : []),
    ['atacar', 'Atacar'],
    ...(book?.spells?.length ? ([['conjuros', 'Conjuros']] as [Tab, string][]) : []),
    ...(character ? ([['rasgos', 'Rasgos']] as [Tab, string][]) : []),
    ...(token ? ([['mas', 'Más acciones']] as [Tab, string][]) : []),
    ['pruebas', 'Tiradas'],
  ];
  const current = tabs.some(([t]) => t === tab) ? tab : 'atacar';
  const openAttack = current === 'atacar' ? attacks.find((a) => `a:${a.id}` === openId) : undefined;
  const openAct = current === 'mas' ? acts.find((a) => `b:${a.id}` === openId) : undefined;
  const back = () => setOpenId(null);

  const strict = !!token && limited(state, token);
  const fighting = !!token && state.combat.active && token.inCombat;
  const myTurn = fighting && state.combat.turnTokenId === token!.id;
  const turnToken = state.tokens.find((t) => t.id === state.combat.turnTokenId);
  const down = token?.kind === 'pc' && token.hp === 0;
  // ¿Queda algo por hacer? Si no, el botón de terminar se destaca
  const nothingLeft = myTurn && strict && !!whyNotAttack(state, token!, 'accion') && !!whyNot(state, token!, 'adicional') && !movementLeft(state, token!);
  const runAct = (a: BasicAct, open: () => void) => (token && needsTarget(state, token, a.id) ? open() : token && dispatch({ type: 'turn/act', tokenId: token.id, act: a.id, whisper }));
  const rollAttack = (a: (typeof attacks)[number]) => roll(d20(a.toHit), `${a.name} — ataque${modeLabel}`);
  const favs = character && { list: character.favs ?? [], toggle: (key: string) => dispatch({ type: 'character/fav', characterId: character!.id, key, on: !character!.favs?.includes(key) }) };

  // Resultado de lo último que hizo esta ficha (sin repetir la frase que lo anuncia si hay desenlace)
  const mine = outcome && (outcome.who === token?.id || outcome.who === character?.id) ? outcome.lines : [];
  const results = mine.length > 1 ? mine.filter((l) => !/^[⚔✨✦⚠]/.test(l)) : mine;
  const good = (l: string) => /impacta|crítico|recupera|éxito|✗/.test(l);

  return (
    <div className={`quickbar sheet-paper ${myTurn ? 'my-turn' : ''}`} role="toolbar" aria-label={`Acciones de ${name}`}>
      <div className="qb-top">
        <div className="qb-who">
          <Avatar
            name={name}
            color={character?.color ?? token?.color ?? '#9b2a20'}
            imageUrl={character?.imageUrl}
            icon={character ? classIcon(character.className) : monsterIcon(monster?.id, monster?.name)}
            size={38}
          />
          <div>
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
            <HpBar token={token ?? stand} />
          </div>
        </div>
        {token && <TurnTrack {...{ state, token, dispatch }} />}
        <span className="spacer" />
        {myTurn && (
          <button className={`btn ${nothingLeft ? 'primary' : ''} qb-end`} onClick={() => dispatch({ type: 'combat/next' })}>
            Terminar turno
          </button>
        )}
      </div>

      {fighting && strict && !myTurn && turnToken && (
        <p className="qb-notice">
          <span>Es el turno de <b>{turnToken.name}</b>. {name} solo puede usar su reacción.</span>
          {canControl(state, turnToken) && (
            <button className="btn tiny" onClick={() => onFocus(turnToken.id)}>
              Ir a {turnToken.name}
            </button>
          )}
        </p>
      )}
      {results.length > 0 && (
        <div className="qb-result" role="status">
          {results.map((l, i) => (
            <span key={i} className={good(l) ? 'good' : ''}>
              {l}
            </span>
          ))}
        </div>
      )}

      {token && !down && <EffectBar {...{ state, token, dispatch, whisper }} onAim={setAimFx} />}

      {down ? (
        <div className="qb-body qb-down">
          <p>
            {name} está a 0 PG. Éxitos {token!.deathSaves.success}/3 · Fallos {token!.deathSaves.fail}/3
          </p>
          <button className="btn primary" disabled={(strict && !myTurn) || token!.deathSaves.success >= 3 || token!.deathSaves.fail >= 3} onClick={() => dispatch({ type: 'turn/act', tokenId: token!.id, act: 'muerte', whisper })}>
            <Icon name="calavera" size={17} /> Tirar salvación de muerte
          </button>
        </div>
      ) : token && aimed ? (
        <div className="qb-body">
          <EffectAim key={aimed.id} {...{ state, token, mode, whisper, dispatch }} effect={aimed} onBack={() => setAimFx(null)} />
        </div>
      ) : (
        <>
          <div className="qb-tabs">
            <div role="tablist" aria-label="Tipo de acción">
              {tabs.map(([t, label]) => (
                <button key={t} role="tab" aria-selected={current === t} aria-label={label} className={current === t ? 'on' : ''} onClick={() => setTab(t)}>
                  {t === 'favoritos' ? '★' : label.split(' ')[0]}
                  {(t === 'favoritos' || t === 'mas') && <span className="tab-word"> {t === 'mas' ? 'acciones' : label}</span>}
                </button>
              ))}
            </div>
            <div className="qb-mode" role="group" aria-label="Modo de tirada de d20">
              {(
                [
                  ['desventaja', 'Desventaja', 'Tira 2d20 y usa el menor'],
                  ['normal', 'Normal', 'Tira 1d20. Las ventajas por estados se aplican solas'],
                  ['ventaja', 'Ventaja', 'Tira 2d20 y usa el mayor'],
                ] as const
              ).map(([m, label, tip]) => (
                <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)} aria-pressed={mode === m} title={tip}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <Favs.Provider value={favs ?? null}>
          <div className="qb-body">
            {current === 'favoritos' && character && <FavTab key={character.id} {...{ state, character, token, attacks, features, acts, mode, whisper, dispatch, runAct }} onRoll={rollAttack} />}
            {current === 'atacar' &&
              (token && openAttack ? (
                <AttackPanel key={openAttack.id} {...{ state, token, mode, whisper, dispatch }} attack={openAttack} onBack={back} />
              ) : (
                <AttackTab {...{ state, token, attacks }} onOpen={(id) => setOpenId(`a:${id}`)} onRoll={rollAttack} />
              ))}
            {current === 'conjuros' && book && <SpellBar {...{ state, dispatch, token, mode, whisper }} character={book} />}
            {current === 'rasgos' && character && (
              <>
                <Resources character={character} dispatch={dispatch} editable />
                <FeatureTab key={character.id} {...{ state, character, features, token, whisper, dispatch }} />
              </>
            )}
            {current === 'mas' &&
              token &&
              (openAct ? (
                <ActPanel key={openAct.id} {...{ state, token, whisper, dispatch }} act={openAct} onBack={back} />
              ) : (
                <div className="act-grid">
                  {acts.map((a) => (
                    <ActCard key={a.id} {...{ state, token }} act={a} onClick={() => runAct(a, () => setOpenId(`b:${a.id}`))} />
                  ))}
                </div>
              ))}
            {current === 'mas' && token && !openAct && Object.keys(token.auto ?? {}).length > 0 && (
              <div className="auto-list">
                <span className="muted small">Reacciones automáticas:</span>
                {Object.entries(token.auto!).map(([k, v]) => (
                  <button
                    key={k}
                    className="btn tiny"
                    title="Clic para que vuelva a preguntar"
                    onClick={() => dispatch({ type: 'token/update', id: token.id, patch: { auto: Object.fromEntries(Object.entries(token.auto!).filter(([x]) => x !== k)) } })}
                  >
                    {REACTION_NAME[k] ?? k}: {v} ✕
                  </button>
                ))}
              </div>
            )}
            {current === 'pruebas' && (
              <>
                <div className="qb-group qb-abilities">
                  <span className="qb-mode" role="group" aria-label="Tipo de tirada">
                    {(['prueba', 'salvacion'] as const).map((k) => (
                      <button key={k} className={checks === k ? 'on' : ''} aria-pressed={checks === k} onClick={() => setChecks(k)}>
                        {k === 'prueba' ? 'Prueba' : 'Salvación'}
                      </button>
                    ))}
                  </span>
                  {ABILITIES.map((a) => (
                    <button key={a} className="qb-btn ab" onClick={() => roll(d20(abilityBonus(a)), `${checks === 'salvacion' ? 'Salvación' : 'Prueba'} de ${ABILITY_NAME[a]}${modeLabel}`)} title={`${checks === 'prueba' ? 'Prueba' : 'Salvación'} de ${ABILITY_NAME[a]}`}>
                      {ABILITY_LABEL[a]} <b>{formatMod(abilityBonus(a))}</b>
                    </button>
                  ))}
                  {character && (
                    <button className="qb-btn" onClick={rollInitiative}>
                      Iniciativa <b>{formatMod(abilityMod(character.abilities.dex))}</b>
                    </button>
                  )}
                </div>
                {character && (
                  <div className="qb-group">
                    {SKILLS.map((s) => (
                      <button key={s.id} className={`qb-btn sub ${character!.skills?.[s.id] ? 'trained' : ''}`} title={`${s.name} (${ABILITY_LABEL[s.ability]})`} onClick={() => roll(d20(skillBonus(character!, s.id)), `${s.name}${modeLabel}`)}>
                        {s.name} <b>{formatMod(skillBonus(character!, s.id))}</b>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
          </Favs.Provider>
        </>
      )}

      <button className="btn ghost tiny qb-close" onClick={() => setCollapsed(true)} aria-label="Minimizar barra de acciones" title="Minimizar">
        ▾
      </button>
    </div>
  );
}
