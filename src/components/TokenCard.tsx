import { useState } from 'react';
import type { CampaignView, Token } from '../../shared/types.ts';
import { CONDITIONS } from '../../shared/rules.ts';
import { SRD_MONSTERS } from '../../shared/srd.ts';
import { formatMod } from '../../shared/dice.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { HpBar, NumberField } from './ui.tsx';
import { ask } from '../lib/dialogs.tsx';
import { isPrivateRoll } from '../lib/rollPrefs.ts';

export function canControl(state: CampaignView, t: Token) {
  return state.me.isGm || (t.owner !== '' && t.owner.toLowerCase() === state.me.name.toLowerCase());
}

/** Controles de una ficha: PG, daño/curación, estados, salvaciones de muerte y acciones del monstruo. */
export default function TokenCard({ state, token, dispatch, compact }: { state: CampaignView; token: Token; dispatch: Dispatch; compact?: boolean }) {
  const [amount, setAmount] = useState("");
  const [showConds, setShowConds] = useState(false);
  const [rounds, setRounds] = useState(0);
  const mine = canControl(state, token);
  const isGm = state.me.isGm;
  const update = (patch: Partial<Token>) => dispatch({ type: 'token/update', id: token.id, patch });
  const toggleCond = (name: string) => {
    const has = token.conditions.includes(name);
    const condRounds = { ...(token.condRounds ?? {}) };
    if (has) delete condRounds[name];
    else if (rounds > 0) condRounds[name] = rounds;
    update({ conditions: has ? token.conditions.filter((c) => c !== name) : [...token.conditions, name], condRounds });
  };

  const monster = token.kind === 'monster' && isGm ? [...SRD_MONSTERS, ...state.monsters].find((m) => m.id === token.refId) : undefined;

  // Entrada rápida: "7" o "-7" = daño, "+7" = curación
  const parsed = /^\s*([+-]?)\s*(\d+)\s*$/.exec(amount);
  const applyAmount = (sign?: 1 | -1) => {
    if (!parsed) return;
    const n = Number(parsed[2]);
    if (!n) return;
    const s = sign ?? (parsed[1] === "+" ? -1 : 1);
    dispatch({ type: 'token/damage', id: token.id, amount: n * s });
    setAmount("");
  };

  const roll = (expression: string, label: string) => dispatch({ type: 'chat/roll', expression, label: `${token.name}: ${label}`, whisper: isPrivateRoll() || (isGm && token.kind !== 'pc' && token.hidden) });

  const rotate = (dir: 1 | -1) => update({ rotation: ((token.rotation ?? 0) + dir + 4) % 4 });

  // Atrezo: solo girar, tamaño, ocultar y quitar
  if (token.prop) {
    if (!isGm) return null;
    return (
      <div className="token-card">
        <div className="row gap wrap small-fields">
          <button className="btn small" onClick={() => rotate(-1)} title="Girar 90° a la izquierda">
            ⟲ Girar
          </button>
          <button className="btn small" onClick={() => rotate(1)} title="Girar 90° a la derecha">
            Girar ⟳
          </button>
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
        </div>
        <div className="row gap">
          <label className="check">
            <input type="checkbox" checked={token.hidden} onChange={(e) => update({ hidden: e.target.checked })} /> Oculto
          </label>
          <span className="spacer" />
          <button className="btn tiny danger ghost" onClick={() => dispatch({ type: 'token/remove', id: token.id })}>
            Quitar
          </button>
        </div>
      </div>
    );
  }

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
                {token.condRounds?.[c] ? <b className="cond-rounds" title="Rondas restantes"> {token.condRounds[c]}r</b> : null}
                {mine && ' ✕'}
              </button>
            );
          })}
        </div>
      )}

      {(mine || isGm) && (
        <>
          <div className="row gap">
            <input
              className="num w-amount"
              inputMode="numeric"
              value={amount}
              placeholder="-7 / +5"
              aria-label="Daño o curación: 7 o -7 resta, +7 cura; Intro para aplicar"
              title="7 o -7 resta PG, +7 cura. Intro para aplicar"
              onChange={(e) => setAmount(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && applyAmount()}
            />
            <button className="btn small danger" onClick={() => applyAmount(1)} disabled={!parsed}>
              Daño
            </button>
            <button className="btn small heal" onClick={() => applyAmount(-1)} disabled={!parsed}>
              Curar
            </button>
            <button className="btn small ghost" onClick={() => setShowConds((v) => !v)}>
              Estados
            </button>
            <button className="btn small ghost" onClick={() => rotate(1)} title="Girar la miniatura 90° (se ve en 3D)" aria-label="Girar la miniatura">
              ⟳
            </button>
          </div>

          {showConds && (
            <div className="cond-picker">
              <label className="inline cond-duration" title="Se descuenta al empezar el turno de esta ficha; 0 = sin límite">
                Duración
                <NumberField value={rounds} min={0} max={100} onChange={(n) => setRounds(Math.max(0, Math.min(100, n)))} />
                rondas
              </label>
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
              <button className="btn tiny danger ghost" onClick={async () => (await ask(`¿Quitar ${token.name} de la mesa?`, { confirm: 'Quitar', danger: true })) && dispatch({ type: 'token/remove', id: token.id })}>
                Quitar
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
