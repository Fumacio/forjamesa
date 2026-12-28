import { useState } from 'react';
import type { CampaignView, Token, TokenKind } from '../../shared/types.ts';
import { encounterDifficulty, TOKEN_COLORS } from '../../shared/rules.ts';
import { isFoe } from '../../shared/turns.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { Avatar, classIcon, HpBar, Icon, Modal, NumberField, Popover, tokenIcon } from './ui.tsx';
import TokenCard, { canControl } from './TokenCard.tsx';
import TurnTrack from './TurnTrack.tsx';
import { ask } from '../lib/dialogs.tsx';

const order = (tokens: Token[]) =>
  tokens
    .filter((t) => t.inCombat)
    .sort((a, b) => (b.initiative ?? -99) - (a.initiative ?? -99) || b.initMod - a.initMod || a.name.localeCompare(b.name));

export default function CombatPanel({
  state,
  dispatch,
  onFocus,
  selected,
}: {
  state: CampaignView;
  dispatch: Dispatch;
  onFocus: (id: string) => void;
  selected: string | null;
}) {
  const isGm = state.me.isGm;
  const { combat } = state;
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const list = order(state.tokens);
  const offCombat = state.tokens.filter((t) => !t.inCombat && !t.prop);
  const current = state.tokens.find((t) => t.id === combat.turnTokenId);
  const myTurn = current && !isGm && canControl(state, current);

  const diff = isGm
    ? encounterDifficulty(
        list.filter((t) => t.kind === 'pc').map((t) => state.characters.find((c) => c.id === t.refId)?.level ?? 1),
        list.filter(isFoe).map((t) => t.xp),
      )
    : null;

  return (
    <section className="panel combat">
      <div className="panel-head">
        <h3>{combat.active ? `Ronda ${combat.round}` : 'Iniciativa'}</h3>
        {diff && diff.adjusted > 0 && (
          <span className={`pill diff-${diff.difficulty}`} title={`PX base ${diff.baseXp} · ajustados ${diff.adjusted} · umbrales ${diff.thresholds.join('/')}`}>
            {diff.difficulty}
          </span>
        )}
        <span className="spacer" />
        {isGm && (
          <>
            <button className="btn small ghost" onClick={() => setAdding(true)} title="Añadir combatiente">
              Añadir
            </button>
            <Popover label="Reglas del combate" button="⚙">
              <label className="check">
                <input type="checkbox" checked={!combat.free} onChange={(e) => dispatch({ type: 'combat/free', free: !e.target.checked })} />
                <span>Limitar acciones y movimiento</span>
              </label>
              <p className="muted small">Cada ficha gasta acción, adicional, reacción y movimiento. Sin el límite, todo vale.</p>
            </Popover>
          </>
        )}
      </div>

      {isGm && (
        <div className="combat-controls">
          {!combat.active ? (
            <>
              <button className="btn small" onClick={() => dispatch({ type: 'combat/rollInitiative', which: 'npcs' })} disabled={!list.length}>
                <Icon name="d20" size={15} /> Tirar PNJ
              </button>
              <button className="btn small" onClick={() => dispatch({ type: 'combat/rollInitiative', which: 'all' })} disabled={!list.length}>
                <Icon name="d20" size={15} /> Tirar todos
              </button>
              <button className="btn small primary" onClick={() => dispatch({ type: 'combat/start' })} disabled={!list.length}>
                <Icon name="espadas" size={15} /> Empezar
              </button>
            </>
          ) : (
            <>
              <button className="btn small" onClick={() => dispatch({ type: 'combat/prev' })} title="Turno anterior">
                ◀
              </button>
              <button className="btn small primary grow" onClick={() => dispatch({ type: 'combat/next' })}>
                Siguiente turno ▶
              </button>
              <button className="btn small danger ghost" onClick={async () => (await ask('¿Terminar el combate?', { confirm: 'Terminar combate', danger: true })) && dispatch({ type: 'combat/end' })}>
                Fin
              </button>
            </>
          )}
        </div>
      )}
      {combat.active && combat.free && !isGm && <p className="muted small rules-toggle">Modo libre: sin límite de acciones ni de movimiento.</p>}
      {myTurn && (
        <div className="your-turn">
          <span>¡Es tu turno, {current!.name}!</span>
          <button className="btn small primary" onClick={() => dispatch({ type: 'combat/next' })}>
            Terminar turno
          </button>
        </div>
      )}
      {!isGm && !combat.active && state.tokens.some((t) => t.inCombat && canControl(state, t) && t.initiative === null) && (
        <div className="your-turn">
          <span>Tira tu iniciativa</span>
          <button className="btn small primary" onClick={() => dispatch({ type: 'combat/rollInitiative', which: 'all' })}>
            <Icon name="d20" size={15} /> Tirar iniciativa
          </button>
        </div>
      )}

      <div className="init-list">
        {list.length === 0 && (
          <p className="muted small empty">
            {isGm ? 'Pon a los personajes con «Añadir» y trae monstruos desde el Bestiario.' : 'Aún no hay nadie en la iniciativa.'}
          </p>
        )}
        {list.map((t) => (
          <InitRow key={t.id} t={t} state={state} dispatch={dispatch} isTurn={combat.active && combat.turnTokenId === t.id} open={open === t.id} selected={selected === t.id} onToggle={() => (setOpen(open === t.id ? null : t.id), onFocus(t.id))} />
        ))}
        {isGm && offCombat.length > 0 && (
          <details className="off-combat">
            <summary className="muted small">Fuera de combate ({offCombat.length})</summary>
            {offCombat.map((t) => (
              <InitRow key={t.id} t={t} state={state} dispatch={dispatch} isTurn={false} open={open === t.id} selected={selected === t.id} onToggle={() => (setOpen(open === t.id ? null : t.id), onFocus(t.id))} />
            ))}
          </details>
        )}
        {isGm && combat.active && combat.log.length > 0 && (
          <details className="combat-log">
            <summary className="muted small">Registro del combate</summary>
            <ul>
              {combat.log.slice(-30).reverse().map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </details>
        )}
      </div>

      {adding && <AddCombatant state={state} dispatch={dispatch} onClose={() => setAdding(false)} />}
    </section>
  );
}

function InitRow({
  t,
  state,
  dispatch,
  isTurn,
  open,
  selected,
  onToggle,
}: {
  t: Token;
  state: CampaignView;
  dispatch: Dispatch;
  isTurn: boolean;
  open: boolean;
  selected: boolean;
  onToggle: () => void;
}) {
  return (
    <div className={`init-row ${selected ? 'selected' : ''} ${isTurn ? 'turn' : ''} ${t.hp === 0 ? 'down' : ''} ${t.hidden ? 'hidden-token' : ''}`}>
      <div className="init-main" onClick={onToggle} title="Ver en el mapa y abrir sus controles">
        <span className="init-val" title="Iniciativa">
          {t.initiative ?? '—'}
        </span>
        <Avatar name={t.name} color={t.color} imageUrl={t.imageUrl} icon={tokenIcon(t, state.characters)} size={34} />
        <div className="init-info">
          <div className="init-name">
            {t.name}
            {t.hidden && <Icon name="oculto" size={14} title="Oculta para los jugadores" className="inline-icon" />}
            {t.conditions.length > 0 && <span className="muted small"> · {t.conditions.join(', ')}</span>}
          </div>
          <HpBar token={t} />
          {isTurn && (
            <div onClick={(e) => e.stopPropagation()}>
              <TurnTrack state={state} token={t} dispatch={dispatch} compact />
            </div>
          )}
        </div>
        {t.ac >= 0 && (
          <span className="ac" title="Clase de armadura">
            {t.ac}
          </span>
        )}
      </div>
      {open && <TokenCard state={state} token={t} dispatch={dispatch} compact={false} />}
    </div>
  );
}

function AddCombatant({ state, dispatch, onClose }: { state: CampaignView; dispatch: Dispatch; onClose: () => void }) {
  const [custom, setCustom] = useState({ name: '', kind: 'npc' as TokenKind, hp: 10, ac: 12, initMod: 0, color: TOKEN_COLORS[4], inCombat: true });
  const onTable = new Set(state.tokens.filter((t) => t.kind === 'pc').map((t) => t.refId));
  return (
    <Modal title="Añadir a la mesa" onClose={onClose}>
      <h4>Personajes</h4>
      {state.characters.length === 0 && <p className="muted small">No hay personajes. Créalos en la pestaña Personajes.</p>}
      <div className="pick-list">
        {state.characters.map((c) => (
          <button key={c.id} className="pick" disabled={onTable.has(c.id)} onClick={() => dispatch({ type: 'token/addCharacter', characterId: c.id })}>
            <Avatar name={c.name} color={c.color} imageUrl={c.imageUrl} icon={classIcon(c.className)} size={28} />
            <span>
              {c.name} <span className="muted small">· {c.className} {c.level}</span>
            </span>
            <span className="muted small">{onTable.has(c.id) ? 'en mesa' : 'añadir'}</span>
          </button>
        ))}
      </div>
      {state.characters.some((c) => !onTable.has(c.id)) && (
        <button
          className="btn small"
          onClick={() => state.characters.filter((c) => !onTable.has(c.id)).forEach((c) => dispatch({ type: 'token/addCharacter', characterId: c.id }))}
        >
          Añadir todo el grupo
        </button>
      )}
      <hr />
      <h4>Ficha rápida (PNJ, objeto, criatura improvisada)</h4>
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          dispatch({ type: 'token/addCustom', ...custom, name: custom.name || 'PNJ' });
          setCustom({ ...custom, name: '' });
        }}
      >
        <label className="span2">
          Nombre
          <input value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} placeholder="Capitana Mara" />
        </label>
        <label>
          Tipo
          <select value={custom.kind} onChange={(e) => setCustom({ ...custom, kind: e.target.value as TokenKind })}>
            <option value="npc">PNJ</option>
            <option value="monster">Monstruo</option>
            <option value="object">Objeto</option>
          </select>
        </label>
        <label>
          Color
          <input type="color" value={custom.color} onChange={(e) => setCustom({ ...custom, color: e.target.value })} />
        </label>
        <label>
          PG
          <NumberField value={custom.hp} min={1} onChange={(n) => setCustom({ ...custom, hp: n })} />
        </label>
        <label>
          CA
          <NumberField value={custom.ac} onChange={(n) => setCustom({ ...custom, ac: n })} />
        </label>
        <label>
          Mod. iniciativa
          <NumberField value={custom.initMod} onChange={(n) => setCustom({ ...custom, initMod: n })} />
        </label>
        <label className="check">
          <input type="checkbox" checked={custom.inCombat} onChange={(e) => setCustom({ ...custom, inCombat: e.target.checked })} /> En combate
        </label>
        <button className="btn primary span2">Añadir ficha</button>
      </form>
    </Modal>
  );
}
