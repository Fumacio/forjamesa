import { useState } from 'react';
import type { CampaignView, Token } from '../../shared/types.ts';
import { CONDITIONS } from '../../shared/rules.ts';
import { SRD_MONSTERS } from '../../shared/srd.ts';
import { formatMod } from '../../shared/dice.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { HpBar, NumberField } from './ui.tsx';

export function canControl(state: CampaignView, t: Token) {
  return state.me.isGm || (t.owner !== '' && t.owner.toLowerCase() === state.me.name.toLowerCase());
}

/** Controles de una ficha: PG, daño/curación, estados, salvaciones de muerte y acciones del monstruo. */
export default function TokenCard({ state, token, dispatch, compact }: { state: CampaignView; token: Token; dispatch: Dispatch; compact?: boolean }) {
  const [amount, setAmount] = useState(0);
  const [showConds, setShowConds] = useState(false);
  const mine = canControl(state, token);
  const isGm = state.me.isGm;
  const update = (patch: Partial<Token>) => dispatch({ type: 'token/update', id: token.id, patch });
  const toggleCond = (name: string) =>
    update({ conditions: token.conditions.includes(name) ? token.conditions.filter((c) => c !== name) : [...token.conditions, name] });

  const monster = token.kind === 'monster' && isGm ? [...SRD_MONSTERS, ...state.monsters].find((m) => m.id === token.refId) : undefined;

  const applyAmount = (sign: 1 | -1) => {
    if (!amount) return;
    dispatch({ type: 'token/damage', id: token.id, amount: Math.abs(amount) * sign });
    setAmount(0);
  };

  const roll = (expression: string, label: string) => dispatch({ type: 'chat/roll', expression, label: `${token.name}: ${label}`, whisper: isGm && token.kind !== 'pc' && token.hidden });

  return (
    <div className={`token-card ${compact ? 'compact' : ''}`}>
      <HpBar token={token} />
      {token.conditions.length > 0 && (
        <div className="cond-list">
          {token.conditions.map((c) => {
            const info = CONDITIONS.find((x) => x.name === c);
            return (
              <button key={c} className="cond" title={info?.desc} onClick={() => mine && toggleCond(c)}>
                {info?.icon} {c}
                {mine && ' ✕'}
              </button>
            );
          })}
        </div>
      )}

      {(mine || isGm) && (
        <>
          <div className="row gap">
            <NumberField value={amount} onChange={setAmount} min={0} className="w-amount" title="Cantidad" />
            <button className="btn small danger" onClick={() => applyAmount(1)} disabled={!amount}>
              Daño
            </button>
            <button className="btn small heal" onClick={() => applyAmount(-1)} disabled={!amount}>
              Curar
            </button>
            <button className="btn small ghost" onClick={() => setShowConds((v) => !v)}>
              Estados
            </button>
          </div>

          {showConds && (
            <div className="cond-picker">
              {CONDITIONS.map((c) => (
                <button key={c.name} className={`cond ${token.conditions.includes(c.name) ? 'on' : ''}`} title={c.desc} onClick={() => toggleCond(c.name)}>
                  {c.icon} {c.name}
                </button>
              ))}
            </div>
          )}

          <div className="row gap wrap small-fields">
            {token.maxHp >= 0 && (
              <>
                <label title="Puntos de golpe temporales">
                  PG temp
                  <NumberField value={token.tempHp} min={0} onChange={(n) => update({ tempHp: Math.max(0, n) })} />
                </label>
                {isGm && (
                  <label>
                    PG máx
                    <NumberField value={token.maxHp} min={1} onChange={(n) => update({ maxHp: Math.max(1, n) })} />
                  </label>
                )}
              </>
            )}
            {token.inCombat && (
              <label>
                Inic.
                <NumberField value={token.initiative ?? 0} onChange={(n) => update({ initiative: n })} />
              </label>
            )}
            {isGm && (
              <label>
                CA
                <NumberField value={token.ac} onChange={(n) => update({ ac: n })} />
              </label>
            )}
            {isGm && (
              <label>
                Tamaño
                <select value={token.size} onChange={(e) => update({ size: Number(e.target.value) })}>
                  {[1, 2, 3, 4].map((s) => (
                    <option key={s} value={s}>
                      {s}×{s}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {token.kind === 'pc' && token.hp === 0 && (
            <div className="death-saves">
              <span>Salvaciones de muerte</span>
              <button className="btn small" onClick={() => roll('1d20', 'Salvación de muerte')}>
                Tirar salvación
              </button>
              <div>
                ✔
                {[0, 1, 2].map((i) => (
                  <input
                    key={i}
                    type="checkbox"
                    checked={token.deathSaves.success > i}
                    onChange={() => update({ deathSaves: { ...token.deathSaves, success: token.deathSaves.success > i ? i : i + 1 } })}
                  />
                ))}
                ✖
                {[0, 1, 2].map((i) => (
                  <input
                    key={i}
                    type="checkbox"
                    checked={token.deathSaves.fail > i}
                    onChange={() => update({ deathSaves: { ...token.deathSaves, fail: token.deathSaves.fail > i ? i : i + 1 } })}
                  />
                ))}
              </div>
            </div>
          )}

          {monster && !compact && (
            <div className="monster-actions">
              {monster.actions.map((a) => (
                <div key={a.name} className="maction">
                  <span title={a.text}>{a.name}</span>
                  {a.toHit !== undefined && (
                    <button className="btn tiny" onClick={() => roll(`1d20${formatMod(a.toHit!)}`, `${a.name} (ataque)`)}>
                      {formatMod(a.toHit)}
                    </button>
                  )}
                  {a.damage && (
                    <button className="btn tiny" onClick={() => roll(a.damage!, `${a.name} (daño)`)}>
                      {a.damage}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {isGm && (
            <div className="row gap">
              <label className="check">
                <input type="checkbox" checked={token.hidden} onChange={(e) => update({ hidden: e.target.checked })} /> Oculta
              </label>
              <label className="check">
                <input type="checkbox" checked={token.inCombat} onChange={(e) => update({ inCombat: e.target.checked, initiative: null })} /> En combate
              </label>
              <span className="spacer" />
              <button className="btn tiny danger ghost" onClick={() => confirm(`¿Quitar ${token.name} de la mesa?`) && dispatch({ type: 'token/remove', id: token.id })}>
                Quitar
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
