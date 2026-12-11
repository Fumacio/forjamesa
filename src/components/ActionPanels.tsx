// Pestañas de la barra: atacar, más acciones y rasgos. Cada una muestra tarjetas; al elegir una se apunta.
import { useEffect, useRef, useState } from 'react';
import type { CampaignView, Character, RollMode, Token } from '../../shared/types.ts';
import { critDamage, formatMod } from '../../shared/dice.ts';
import { attackEdge, COST_LABEL, distanceFeet, limited, whyNot, whyNotAttack, type AttackOption, type Cost } from '../../shared/turns.ts';
import { resourcesOf, type Feature } from '../../shared/features.ts';
import { norm } from '../../shared/classes.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { CostMark } from './TurnTrack.tsx';
import AimPanel from './AimPanel.tsx';

/** Botón grande de dos líneas: qué es, y debajo los números o lo que hace. */
export function Card({ cost, title, detail, note, off, color, onClick, badge }: {
  cost?: Cost;
  title: string;
  detail?: string;
  note?: string | null;
  off?: string | null; // motivo por el que no se puede ahora
  color?: string;
  badge?: string;
  onClick: () => void;
}) {
  return (
    <button className={`act-card ${off ? 'off' : ''}`} style={color ? { ['--res' as string]: color } : undefined} title={off ?? detail} onClick={onClick}>
      <span className="act-title">
        {cost && <CostMark cost={cost} used={!!off} />}
        <b>{title}</b>
        {badge && <small>{badge}</small>}
      </span>
      {detail && <span className="act-detail">{detail}</span>}
      {(off || note) && <span className={off ? 'act-off' : 'act-note'}>{off ?? note}</span>}
    </button>
  );
}

const ATTACK_COSTS = ['accion', 'adicional', 'reaccion'] as const;
type AttackCost = (typeof ATTACK_COSTS)[number];

/** Enemigos en pie a los que llega un ataque, o cuánto falta para el más cercano. */
function reachNote(state: CampaignView, token: Token, max: number): string {
  const foes = state.tokens.filter((t) => t.onMap && !t.prop && t.kind !== 'object' && t.hp !== 0 && (t.kind === 'monster') !== (token.kind === 'monster'));
  if (!token.onMap || !foes.length) return '';
  const d = foes.map((t) => distanceFeet(token, t, state.map.feetPerCell));
  const n = d.filter((x) => x <= max).length;
  return n ? `${n} ${n === 1 ? 'enemigo' : 'enemigos'} al alcance` : `el más cercano está a ${Math.min(...d)} pies`;
}

export function AttackTab({ state, token, attacks, onOpen, onRoll }: { state: CampaignView; token?: Token; attacks: AttackOption[]; onOpen: (id: string) => void; onRoll: (a: AttackOption) => void }) {
  if (!attacks.length) return <p className="muted small">Sin ataques. Agrégalos desde la ficha.</p>;
  const costs = token && limited(state, token) ? ATTACK_COSTS.map((c) => whyNotAttack(state, token, c)) : [null];
  const off = costs.every(Boolean) ? costs[0] : null;
  return (
    <div className="act-grid">
      {attacks.map((a) => (
        <Card
          key={a.id}
          title={a.name}
          badge={formatMod(a.toHit)}
          detail={[a.damage && `${a.damage} ${a.damageType}`, `${a.max > a.reach ? `${a.reach}/${a.max}` : a.reach} pies`].filter(Boolean).join(' · ')}
          note={token && reachNote(state, token, a.max)}
          off={off}
          onClick={() => (token ? onOpen(a.id) : onRoll(a))}
        />
      ))}
    </div>
  );
}

export function AttackPanel({ state, token, attack: a, mode, whisper, dispatch, onBack }: {
  state: CampaignView;
  token: Token;
  attack: AttackOption;
  mode: RollMode;
  whisper: boolean;
  dispatch: Dispatch;
  onBack: () => void;
}) {
  const strict = limited(state, token);
  const why = Object.fromEntries(ATTACK_COSTS.map((c) => [c, whyNotAttack(state, token, c)])) as Record<AttackCost, string | null>;
  const [pick, setPick] = useState<AttackCost | null>(null);
  // Si lo elegido ya se gastó, pasa a lo siguiente que quede. La reacción en el turno propio hay que elegirla a mano
  const isTurn = state.combat.turnTokenId === token.id;
  const auto = (c: AttackCost) => !why[c] && (c === 'accion' || (c === 'adicional' ? (token.turn?.bonusAttacks ?? 0) > 0 : !isTurn));
  const as = pick && !why[pick] ? pick : (ATTACK_COSTS.find(auto) ?? 'accion');
  const choices = ATTACK_COSTS.filter((c) => !why[c]);
  const roll = (expression: string, label: string) => dispatch({ type: 'chat/roll', expression, label: `${token.name}: ${a.name} — ${label}`, whisper });
  const left = as === 'accion' ? token.turn?.attacks : as === 'adicional' ? token.turn?.bonusAttacks : 0;
  const done = useRef(false);
  const attack = async (targetId?: string) => {
    if (await dispatch({ type: 'turn/attack', tokenId: token.id, attack: a.id, targetId, as, mode, whisper })) done.current = true;
  };
  // Sin golpes pendientes se vuelve a la lista, donde se ve el resultado
  const spent = strict && !!why[as];
  useEffect(() => {
    if (spent && done.current) onBack();
  }, [spent]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <AimPanel
      {...{ state, token, onBack }}
      title={a.name}
      facts={[formatMod(a.toHit), a.damage && `${a.damage} ${a.damageType}`, mode !== 'normal' && mode, !!left && (left === 1 ? 'queda 1 golpe' : `quedan ${left} golpes`)].filter(Boolean).join(' · ')}
      text={a.text}
      max={a.max}
      why={strict ? why[as] : null}
      verb="Atacar"
      hint={(t) => {
        const e = attackEdge(state, token, t, a.reach);
        return e.adv.length === 0 && e.dis.length === 0 ? null : e.adv.length && e.dis.length ? null : e.adv.length ? { text: `ventaja: ${e.adv[0]}`, good: true } : { text: `desventaja: ${e.dis[0]}` };
      }}
      onGo={(ids) => attack(ids[0])}
      noTarget={
        <details className="aim-more">
          <summary>Otras tiradas</summary>
          <button className="btn tiny" disabled={strict && !!why[as]} onClick={() => attack()}>
            Atacar sin objetivo
          </button>
          {a.damage && (
            <>
              <button className="btn tiny" onClick={() => roll(a.damage, `daño ${a.damageType}`)} title="Solo los dados: no gasta nada ni aplica daño">
                Solo daño
              </button>
              <button className="btn tiny" onClick={() => roll(critDamage(a.damage), 'daño crítico')} title="Dados dobles: no gasta nada ni aplica daño">
                Daño crítico
              </button>
            </>
          )}
        </details>
      }
    >
      {strict && choices.length > 1 && (
        <span className="qb-cost" role="group" aria-label="Qué gasta">
          {choices.map((c) => (
            <button key={c} className={as === c ? 'on' : ''} aria-pressed={as === c} onClick={() => setPick(c)}>
              <CostMark cost={c} /> {COST_LABEL[c]}
            </button>
          ))}
        </span>
      )}
    </AimPanel>
  );
}

export interface BasicAct {
  id: string;
  name: string;
  text: string;
}
const NEEDS_TARGET = ['agarrar', 'empujar', 'ayudar'];
export const needsTarget = (id: string) => NEEDS_TARGET.includes(id);
export const whyNotAct = (state: CampaignView, token: Token, id: string) =>
  id === 'levantarse' || id === 'muerte' ? null : id === 'agarrar' || id === 'empujar' ? whyNotAttack(state, token, 'accion') : whyNot(state, token, 'accion');

export function ActPanel({ state, token, act, whisper, dispatch, onBack }: { state: CampaignView; token: Token; act: BasicAct; whisper: boolean; dispatch: Dispatch; onBack: () => void }) {
  return (
    <AimPanel
      {...{ state, token, onBack }}
      title={act.name}
      text={act.text}
      max={5}
      friendly={act.id === 'ayudar'}
      why={whyNotAct(state, token, act.id)}
      verb={act.name}
      onGo={async (targets) => (await dispatch({ type: 'turn/act', tokenId: token.id, act: act.id, targets, whisper })) && onBack()}
    />
  );
}

const COST_TEXT: Record<Cost, string> = { accion: 'acción', adicional: 'acción adicional', reaccion: 'reacción', libre: 'gratis' };

/** Rasgos: primero los que se usan, con lo que cuestan; los pasivos quedan plegados. */
export function FeatureTab({ state, character, features, token, whisper, dispatch }: {
  state: CampaignView;
  character: Character;
  features: Feature[];
  token?: Token;
  whisper: boolean;
  dispatch: Dispatch;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const res = resourcesOf(character);
  const usable = features.filter((f) => f.cost);
  const passive = features.filter((f) => !f.cost);
  const open = features.find((f) => f.id === openId);
  const blocked = (f: Feature): string | null => {
    const r = f.resource ? res.find((x) => x.id === f.resource) : undefined;
    if (f.resource && !r) return 'Todavía no tiene ese recurso';
    if (r && r.left < (f.use ?? 1)) return `No queda ${r.name.toLowerCase()}`;
    return token && f.cost ? whyNot(state, token, f.cost) : null;
  };
  if (open) return <FeatureUse key={open.id} {...{ state, character, token, whisper, dispatch }} feature={open} why={open.cost ? blocked(open) : null} onBack={() => setOpenId(null)} />;
  return (
    <>
      {!features.length && <p className="muted small">Sin rasgos. Agrégalos desde la ficha.</p>}
      <div className="act-grid">
        {usable.map((f) => {
          const r = f.resource ? res.find((x) => x.id === f.resource) : undefined;
          // El nombre del recurso sobra cuando es el del propio rasgo
          const price = r && (norm(r.name) === f.id ? `${r.left} de ${r.total}` : f.effect?.kind === 'pool' ? `quedan ${r.left}` : `${f.use ?? 1} ${r.name.toLowerCase()}`);
          return <Card key={f.id} cost={f.cost} title={f.name} badge={price || undefined} detail={f.text} off={blocked(f)} color={r?.color} onClick={() => setOpenId(f.id)} />;
        })}
      </div>
      {passive.length > 0 && (
        <details className="qb-passive">
          <summary>Rasgos pasivos ({passive.length})</summary>
          <div className="act-grid">
            {passive.map((f) => (
              <Card key={f.id} title={f.name} detail={f.text} onClick={() => setOpenId(f.id)} />
            ))}
          </div>
        </details>
      )}
    </>
  );
}

function FeatureUse({ state, character, token, feature: f, why, whisper, dispatch, onBack }: {
  state: CampaignView;
  character: Character;
  token?: Token;
  feature: Feature;
  why: string | null;
  whisper: boolean;
  dispatch: Dispatch;
  onBack: () => void;
}) {
  const e = f.effect;
  const who = e && 'who' in e ? e.who : e?.kind === 'pool' ? 'uno' : 'yo';
  const range = (e && 'range' in e && e.range) || 5;
  const [amount, setAmount] = useState(5);
  const left = f.resource ? (resourcesOf(character).find((r) => r.id === f.resource)?.left ?? 0) : 0;
  const friendly = !!e && e.kind !== 'save';
  const facts = [f.cost ? COST_TEXT[f.cost] : 'pasivo', e?.kind === 'save' && `CD ${e.dc(character)}`, e && 'dice' in e && e.dice(character), who !== 'yo' && `${range} pies`].filter(Boolean).join(' · ');
  if (!f.cost)
    return (
      <div className="aim">
        <div className="aim-head">
          <button className="btn small ghost" onClick={onBack}>
            ← Volver
          </button>
          <div className="aim-title">
            <strong>{f.name}</strong> <span className="muted">{facts}</span>
          </div>
        </div>
        <div className="aim-text">{f.text}</div>
      </div>
    );
  return (
    <AimPanel
      {...{ state, token, why, friendly, onBack }}
      title={f.name}
      facts={facts}
      text={f.text}
      max={range}
      limit={who === 'yo' ? 0 : who === 'uno' ? 1 : 20}
      self={friendly}
      verb="Usar"
      onGo={async (targets) => (await dispatch({ type: 'feature/use', characterId: character.id, feature: f.id, targets, amount: Math.min(amount, left), whisper })) && onBack()}
    >
      {e?.kind === 'pool' && (
        <label className="aim-extra">
          PG a curar (de {left}){' '}
          <input className="num" type="number" min={1} max={left} value={Math.min(amount, left)} onChange={(ev) => setAmount(Math.max(1, Math.min(left, Number(ev.target.value) || 1)))} />
        </label>
      )}
    </AimPanel>
  );
}
