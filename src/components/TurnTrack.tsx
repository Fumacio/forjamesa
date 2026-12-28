import type { CampaignView, Character, Token } from '../../shared/types.ts';
import { legendLeft, limited, monsterOf, movementLeft, speedOf, turnOf, type Cost } from '../../shared/turns.ts';
import { resourcesOf } from '../../shared/features.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { canControl } from './TokenCard.tsx';

/** Marca de acción, adicional o reacción: la forma la distingue además del color. */
export const CostMark = ({ cost, used }: { cost: Cost; used?: boolean }) => <i className={`cost-mark ${cost} ${used ? 'used' : ''}`} aria-hidden />;

const ROWS = [
  { what: 'action', cost: 'accion', label: 'Acción' },
  { what: 'bonus', cost: 'adicional', label: 'Adicional' },
  { what: 'reaction', cost: 'reaccion', label: 'Reacción' },
] as const;

/** Lo que le queda a una ficha en su turno: acción, adicional, reacción y movimiento. */
export default function TurnTrack({ state, token, dispatch, compact }: { state: CampaignView; token: Token; dispatch: Dispatch; compact?: boolean }) {
  if (!limited(state, token)) return null;
  const turn = turnOf(token);
  const mine = canControl(state, token);
  const isTurn = state.combat.turnTokenId === token.id;
  const total = speedOf(state, token) + turn.extraMove;
  const left = movementLeft(state, token);
  const used = { action: turn.action && turn.extraActions <= 0, bonus: turn.bonus, reaction: turn.reaction };
  const extra = {
    action: turn.attacks > 0 ? `${turn.attacks} ${turn.attacks === 1 ? 'golpe' : 'golpes'}` : turn.extraActions > 0 ? 'extra' : '',
    bonus: turn.bonusAttacks > 0 ? `${turn.bonusAttacks} ${turn.bonusAttacks === 1 ? 'golpe' : 'golpes'}` : '',
    reaction: '',
  };
  const legend = state.me.isGm ? legendLeft(monsterOf(state, token), token) : 0;
  return (
    <div className={`turn-track ${compact ? 'compact' : ''}`} role="group" aria-label={`Turno de ${token.name}`}>
      {ROWS.map(({ what, cost, label }) => {
        const off = cost !== 'reaccion' && !isTurn;
        const can = mine && (!used[what] || state.me.isGm);
        return (
          <button
            key={what}
            className={`tt-pip ${used[what] ? 'used' : ''} ${off ? 'off' : ''}`}
            disabled={!can}
            aria-label={`${label}: ${used[what] ? 'gastada' : 'disponible'}`}
            title={`${label} ${used[what] ? 'gastada' : 'disponible'}${off ? ' (no es su turno)' : ''}${can ? (used[what] ? '. Clic para devolverla' : '. Clic para marcarla como gastada') : ''}`}
            onClick={() => dispatch({ type: 'turn/spend', tokenId: token.id, what, used: !used[what] })}
          >
            <CostMark cost={cost} used={used[what]} />
            {!compact && (
              <span>
                {label}
                {used[what] && <em className="sr-only"> usada</em>}
              </span>
            )}
            {extra[what] && <small>{extra[what]}</small>}
          </button>
        );
      })}
      <span className={`tt-move ${isTurn ? '' : 'off'}`} title={`Le quedan ${left} de ${total} pies de movimiento`}>
        <i style={{ width: `${total ? (left / total) * 100 : 0}%` }} />
        <b>{compact ? `${left}/${total} pies` : left ? `${left} pies para moverte` : 'sin movimiento'}</b>
      </span>
      {legend > 0 && !compact && (
        <span className="tt-legend" title="Se usan al final del turno de otra criatura y vuelven al empezar el suyo">
          Legendarias {legend}
        </span>
      )}
      {turn.undo && mine && !compact && (
        <button className="btn tiny ghost" onClick={() => dispatch({ type: 'turn/undoMove', tokenId: token.id })} title="Vuelve a la casilla anterior y recupera ese movimiento">
          ↶ Deshacer paso
        </button>
      )}
    </div>
  );
}

/** Ki, furia, inspiración… con lo que queda de cada uno. */
export function Resources({ character, dispatch, editable }: { character: Character; dispatch: Dispatch; editable: boolean }) {
  const list = resourcesOf(character);
  if (!list.length) return null;
  const set = (resource: string, used: number) => dispatch({ type: 'resource/set', characterId: character.id, resource, used });
  return (
    <div className="res-list">
      {list.map((r) => (
        <span key={r.id} className="res" style={{ ['--res' as string]: r.color }} title={`${r.name}: quedan ${r.left} de ${r.total}. Vuelve con un descanso ${r.rest}`}>
          <span className="res-name">{r.name}</span>
          {r.total <= 6 ? (
            <span className="res-pips" role="group" aria-label={`${r.name}: quedan ${r.left} de ${r.total}`}>
              {Array.from({ length: r.total }, (_, i) => (
                <button key={i} className={i < r.left ? 'on' : ''} disabled={!editable} aria-label={`${r.name} ${i + 1}: ${i < r.left ? 'disponible' : 'gastado'}`} onClick={() => set(r.id, r.total - (i < r.left ? i : i + 1))} />
              ))}
            </span>
          ) : (
            <span className="res-count">
              <button disabled={!editable || !r.left} onClick={() => set(r.id, r.used + 1)} aria-label={`Gastar 1 de ${r.name}`}>
                −
              </button>
              <b>
                {r.left}/{r.total}
              </b>
              <button disabled={!editable || !r.used} onClick={() => set(r.id, r.used - 1)} aria-label={`Recuperar 1 de ${r.name}`}>
                +
              </button>
            </span>
          )}
        </span>
      ))}
    </div>
  );
}
