// Pestañas de la barra: atacar, más acciones y rasgos. Cada una muestra tarjetas; al elegir una se apunta.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { CampaignView, Character, RollMode, Token } from '../../shared/types.ts';
import { ABILITY_LABEL } from '../../shared/rules.ts';
import { critDamage, formatMod } from '../../shared/dice.ts';
import { attackEdge, COST_LABEL, distanceFeet, legendLeft, limited, monsterOf, sideOf, whyNot, whyNotAttack, type AttackOption, type Cost } from '../../shared/turns.ts';
import { isMultiattack, readAction } from '../../shared/monsterActions.ts';
import { PROMPTED_FEATURES, resourcesOf, type Feature } from '../../shared/features.ts';
import { norm } from '../../shared/classes.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { CostMark } from './TurnTrack.tsx';
import AimPanel from './AimPanel.tsx';

/** Favoritos del personaje activo. Sin valor (monstruos) no hay estrella. */
export const Favs = createContext<{ list: string[]; toggle: (key: string) => void } | null>(null);
// Por nombre y no por id: así siguen marcados al volver a importar la ficha
export const attackKey = (a: AttackOption) => `a:${norm(a.name)}`;

/** Botón grande de dos líneas: qué es, y debajo los números o lo que hace. */
export function Card({ fav, ...p }: CardProps & { fav?: string }) {
  const favs = useContext(Favs);
  if (!fav || !favs) return <CardButton {...p} />;
  const on = favs.list.includes(fav);
  return (
    <div className="act-wrap">
      <CardButton {...p} />
      <button className={`act-fav ${on ? 'on' : ''}`} aria-pressed={on} aria-label={`${p.title}: favorito`} title={on ? 'Quitar de favoritos' : 'Agregar a favoritos'} onClick={() => favs.toggle(fav)}>
        {on ? '★' : '☆'}
      </button>
    </div>
  );
}

interface CardProps {
  cost?: Cost;
  title: string;
  detail?: string;
  note?: string | null;
  off?: string | null; // motivo por el que no se puede ahora
  color?: string;
  badge?: string;
  icon?: ReactNode;
  onClick: () => void;
}
function CardButton({ cost, title, detail, note, off, color, onClick, badge, icon }: CardProps) {
  return (
    <button className={`act-card ${off ? 'off' : ''} ${icon ? 'with-icon' : ''}`} style={color ? { ['--res' as string]: color } : undefined} title={off ?? detail} onClick={onClick}>
      {icon}
      <span className="act-title">
        {cost && <CostMark cost={cost} used={!!off} />}
        <b>{title}</b>
        {badge && <small>{badge}</small>}
      </span>
      {detail && <span className="act-detail">{detail}</span>}
      {(off ? !off.startsWith('No es el turno') : note) && <span className={off ? 'act-off' : 'act-note'}>{off ? off.replace(/^.* ya gastó su (.+?)( este turno| \(.*)?$/, 'Ya gastó su $1') : note}</span>}
    </button>
  );
}

const ATTACK_COSTS = ['accion', 'adicional', 'reaccion'] as const;
type AttackCost = (typeof ATTACK_COSTS)[number];

/** Enemigos en pie a los que llega un ataque, o cuánto falta para el más cercano. */
function reachNote(state: CampaignView, token: Token, max: number): string {
  const foes = state.tokens.filter((t) => t.onMap && !t.prop && t.kind !== 'object' && t.hp !== 0 && sideOf(t) !== sideOf(token));
  if (!token.onMap || !foes.length) return '';
  const d = foes.map((t) => distanceFeet(token, t, state.map.feetPerCell));
  const n = d.filter((x) => x <= max).length;
  return n ? `${n} ${n === 1 ? 'enemigo' : 'enemigos'} al alcance` : `el más cercano está a ${Math.min(...d)} pies`;
}

/** Motivo por el que ese ataque no se puede hacer gastando eso. */
function whyCost(state: CampaignView, t: Token, cost: AttackCost, a: AttackOption): string | null {
  if (cost === 'reaccion' && !a.legend && !state.me.isGm && limited(state, t) && !t.conditions.includes('Preparado')) return 'Con la reacción solo se ataca al Preparar o cuando la mesa lo ofrece';
  return whyNotAttack(state, t, cost, a);
}
/** Lo que va a gastar si no se elige otra cosa. null = no puede ahora. */
function autoCost(state: CampaignView, t: Token, a: AttackOption): AttackCost | null {
  const isTurn = state.combat.turnTokenId === t.id;
  return ATTACK_COSTS.find((c) => (c !== 'reaccion' || !isTurn) && !whyCost(state, t, c, a)) ?? null;
}

export function AttackTab({ state, token, attacks, onOpen, onRoll }: { state: CampaignView; token?: Token; attacks: AttackOption[]; onOpen: (id: string) => void; onRoll: (a: AttackOption) => void }) {
  if (!attacks.length) return <p className="muted small">Sin ataques. Agrégalos desde la ficha.</p>;
  return (
    <div className="act-grid">
      {attacks.map((a) => (
        <AttackCard key={a.id} {...{ state, token }} attack={a} onClick={() => (token ? onOpen(a.id) : onRoll(a))} />
      ))}
    </div>
  );
}
export function AttackCard({ state, token, attack: a, onClick }: { state: CampaignView; token?: Token; attack: AttackOption; onClick: () => void }) {
  const as = token && autoCost(state, token, a);
  const strict = !!token && limited(state, token);
  return (
    <Card
      fav={attackKey(a)}
      cost={a.legend ? 'libre' : strict ? (as ?? (a.bonus ? 'adicional' : 'accion')) : undefined}
      title={a.name}
      badge={a.legend ? `legendaria ${a.legend}` : formatMod(a.toHit)}
      detail={[a.damage && `${a.damage} ${a.damageType}`, `${a.max > a.reach ? `${a.reach}/${a.max}` : a.reach} pies`].filter(Boolean).join(' · ')}
      note={token && reachNote(state, token, a.max)}
      off={strict && !as ? whyCost(state, token, a.bonus ? 'adicional' : 'accion', a) : null}
      onClick={onClick}
    />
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
  const why = Object.fromEntries(ATTACK_COSTS.map((c) => [c, whyCost(state, token, c, a)])) as Record<AttackCost, string | null>;
  const [pick, setPick] = useState<AttackCost | null>(null);
  // Si lo elegido ya se gastó, pasa a lo siguiente que quede. La reacción en el turno propio hay que elegirla a mano
  const as = pick && !why[pick] ? pick : (autoCost(state, token, a) ?? (a.bonus ? 'adicional' : 'accion'));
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
      {strict && !a.legend && choices.length > 1 && (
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
/** Acción especial de un monstruo, leída de su texto. */
export function moveOf(state: CampaignView, token: Token, id: string) {
  const a = id.startsWith('m:') ? monsterOf(state, token)?.actions.find((x) => x.name === id.slice(2)) : undefined;
  return a && !isMultiattack(a) ? readAction(a) : undefined;
}
export function needsTarget(state: CampaignView, token: Token, id: string) {
  const m = moveOf(state, token, id);
  return NEEDS_TARGET.includes(id) || !!(m && (m.save || m.dice || m.heal));
}
export function whyNotAct(state: CampaignView, token: Token, id: string): string | null {
  const m = moveOf(state, token, id);
  if (!m) return whyNotBasic(state, token, id);
  const name = id.slice(2);
  if (m.uses && (token.spent?.[`u:${name}`] ?? 0) >= m.uses) return 'Sin usos por hoy';
  if (!limited(state, token)) return null;
  if (/^parada/i.test(name)) return 'La mesa la ofrece sola cuando toca';
  if (token.spent?.[`r:${name}`]) return `Se recarga con ${m.recharge}${m.recharge! < 6 ? '–6' : ''} al empezar su turno`;
  if (m.legend) return state.combat.turnTokenId === token.id ? 'Al final del turno de otra criatura' : legendLeft(monsterOf(state, token), token) < m.legend ? 'Sin acciones legendarias' : null;
  return whyNot(state, token, m.cost);
}
const whyNotBasic = (state: CampaignView, token: Token, id: string) =>
  id === 'levantarse' || id === 'muerte' ? null : id === 'agarrar' || id === 'empujar' ? whyNotAttack(state, token, 'accion') : whyNot(state, token, 'accion');

export function ActCard({ state, token, act, onClick }: { state: CampaignView; token: Token; act: BasicAct; onClick: () => void }) {
  const cost = limited(state, token) ? (moveOf(state, token, act.id)?.cost ?? (act.id === 'levantarse' ? 'libre' : 'accion')) : undefined;
  return <Card fav={`b:${act.id}`} cost={cost} title={act.name} detail={act.text} off={whyNotAct(state, token, act.id)} onClick={onClick} />;
}

export function ActPanel({ state, token, act, whisper, dispatch, onBack }: { state: CampaignView; token: Token; act: BasicAct; whisper: boolean; dispatch: Dispatch; onBack: () => void }) {
  const m = moveOf(state, token, act.id);
  const [area] = useState(() => m?.area ?? null);
  return (
    <AimPanel
      {...{ state, token, onBack }}
      title={act.name}
      text={act.text}
      area={area}
      facts={m && [m.legend ? `legendaria ${m.legend}` : COST_TEXT[m.cost], m.dice && `${m.dice} ${m.type}`, m.save && `${ABILITY_LABEL[m.save.ability]} CD ${m.save.dc}`, m.condition?.toLowerCase(), m.heal && `cura ${m.heal}`].filter(Boolean).join(' · ')}
      max={m?.range ?? 5}
      limit={m?.many ? 20 : 1}
      self={!!m?.heal}
      friendly={act.id === 'ayudar' || !!m?.heal}
      why={whyNotAct(state, token, act.id)}
      verb={m ? 'Usar' : act.name}
      onGo={async (targets, at) => (await dispatch({ type: 'turn/act', tokenId: token.id, act: act.id, targets, at, whisper })) && onBack()}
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
  const usable = features.filter((f) => f.cost);
  const passive = features.filter((f) => !f.cost);
  const open = features.find((f) => f.id === openId);
  if (open) return <FeatureUse key={open.id} {...{ state, character, token, whisper, dispatch }} feature={open} onBack={() => setOpenId(null)} />;
  return (
    <>
      {!features.length && <p className="muted small">Sin rasgos. Agrégalos desde la ficha.</p>}
      <div className="act-grid">
        {usable.map((f) => (
          <FeatureCard key={f.id} {...{ state, character, token }} feature={f} onClick={() => setOpenId(f.id)} />
        ))}
      </div>
      {passive.length > 0 && (
        <details className="qb-passive">
          <summary>Rasgos pasivos ({passive.length})</summary>
          <div className="act-grid">
            {passive.map((f) => (
              <FeatureCard key={f.id} {...{ state, character, token }} feature={f} onClick={() => setOpenId(f.id)} />
            ))}
          </div>
        </details>
      )}
    </>
  );
}

function featureOff(state: CampaignView, character: Character, token: Token | undefined, f: Feature): string | null {
  if (!f.cost) return null;
  const r = f.resource ? resourcesOf(character).find((x) => x.id === f.resource) : undefined;
  if (f.resource && !r) return 'Todavía no tiene ese recurso';
  if (r && r.left < (f.use ?? 1)) return `No queda ${r.name.toLowerCase()}`;
  if (token && limited(state, token) && PROMPTED_FEATURES.includes(f.id)) return 'La mesa lo ofrece o lo aplica sola cuando toca';
  return token ? whyNot(state, token, f.cost) : null;
}

export function FeatureCard({ state, character, token, feature: f, onClick }: { state: CampaignView; character: Character; token?: Token; feature: Feature; onClick: () => void }) {
  const r = f.cost && f.resource ? resourcesOf(character).find((x) => x.id === f.resource) : undefined;
  // El nombre del recurso sobra cuando es el del propio rasgo
  const price = r && (norm(r.name) === f.id ? `${r.left} de ${r.total}` : f.effect?.kind === 'pool' ? `quedan ${r.left}` : `${f.use ?? 1} ${r.name.toLowerCase()}`);
  return <Card fav={`r:${f.id}`} cost={f.cost} title={f.name} badge={price || undefined} detail={f.text} off={featureOff(state, character, token, f)} color={r?.color} onClick={onClick} />;
}

export function FeatureUse({ state, character, token, feature: f, whisper, dispatch, onBack }: {
  state: CampaignView;
  character: Character;
  token?: Token;
  feature: Feature;
  whisper: boolean;
  dispatch: Dispatch;
  onBack: () => void;
}) {
  const e = f.effect;
  const why = featureOff(state, character, token, f);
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
