// Conjuros activos de la ficha: qué mantiene, cuánto le queda y cómo volver a usarlos.
import { useState } from 'react';
import type { ActiveEffect, CampaignView, RollMode, Token } from '../../shared/types.ts';
import { areaOf } from '../../shared/areas.ts';
import { attackEdge, limited, whyNot } from '../../shared/turns.ts';
import { ruleOf } from '../../shared/zones.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import AimPanel from './AimPanel.tsx';
import { CostMark } from './TurnTrack.tsx';

export const effectsOf = (state: CampaignView, token?: Token) => (token ? (state.effects ?? []).filter((e) => e.caster === token.id) : []);

const lasts = (n?: number) => (n === undefined || n >= 50 ? '' : n === 1 ? 'última ronda' : `${n} rondas`);

export function EffectBar({ state, token, dispatch, whisper, onAim }: { state: CampaignView; token: Token; dispatch: Dispatch; whisper: boolean; onAim: (id: string) => void }) {
  const list = effectsOf(state, token);
  if (!list.length) return null;
  const start = (e: ActiveEffect) => {
    const use = ruleOf(e)!.use!;
    if (use.kind === 'esprintar' || (use.same && e.marks?.length)) return void dispatch({ type: 'effect/use', id: e.id, whisper });
    onAim(e.id);
  };
  return (
    <div className="fx-bar" role="group" aria-label="Conjuros activos">
      {list.map((e) => {
        const use = ruleOf(e)?.use;
        const why = use && whyNot(state, token, use.cost);
        const info = [e.n !== undefined && `${e.n} ${e.n === 1 ? 'duplicado' : 'duplicados'}`, e.summons?.length && e.summons.length > 1 && `${e.summons.length} criaturas`, lasts(e.rounds)].filter(Boolean).join(' · ');
        return (
          <span key={e.id} className="fx-chip" style={{ ['--spell' as string]: e.color }}>
            <b title={ruleOf(e)?.text}>{e.name}</b>
            {info && <small>{info}</small>}
            {e.conc && <small title="Concentración: recibir daño puede cortarlo">◎</small>}
            {use && (
              <button className="fx-use" disabled={!!why} title={why ?? `${use.label} (${use.cost === 'accion' ? 'acción' : 'acción adicional'})`} onClick={() => start(e)}>
                <CostMark cost={use.cost} used={!!why} /> {use.label}
              </button>
            )}
            <button className="fx-end" title={`Terminar ${e.name}`} aria-label={`Terminar ${e.name}`} onClick={() => dispatch({ type: 'effect/end', id: e.id })}>
              ✕
            </button>
          </span>
        );
      })}
    </div>
  );
}

/** Apuntar un conjuro ya activo: moverlo, pasarlo a otro o repetir su ataque. */
export function EffectAim({ state, token, effect: e, mode, whisper, dispatch, onBack }: { state: CampaignView; token: Token; effect: ActiveEffect; mode: RollMode; whisper: boolean; dispatch: Dispatch; onBack: () => void }) {
  const rule = ruleOf(e)!;
  const use = rule.use!;
  const [area] = useState(() => (use.kind === 'marcar' ? null : areaOf(rule)));
  const moving = use.kind === 'mover' && e.zone;
  return (
    <AimPanel
      {...{ state, token, area, onBack }}
      title={`${e.name}: ${use.label.toLowerCase()}`}
      facts={[use.cost === 'accion' ? 'acción' : 'acción adicional', e.dice && use.kind !== 'marcar' && `${e.dice} ${rule.damageType ?? ''}`, rule.save && `CD ${e.dc}`].filter(Boolean).join(' · ')}
      text={rule.text}
      max={use.range}
      origin={moving ? { x: Math.floor(e.zone!.at.x), y: Math.floor(e.zone!.at.y), size: 1 } : undefined}
      why={whyNot(state, token, use.cost)}
      verb={use.label}
      hint={(t) => {
        if (!rule.attack || !limited(state, token)) return null;
        const g = attackEdge(state, token, t, use.range);
        return !g.adv.length === !g.dis.length ? null : g.adv.length ? { text: `ventaja: ${g.adv[0]}`, good: true } : { text: `desventaja: ${g.dis[0]}` };
      }}
      onGo={async (targets, at) => (await dispatch({ type: 'effect/use', id: e.id, targets, at, mode, whisper })) && onBack()}
    />
  );
}
