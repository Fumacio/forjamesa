// Elegir a quién: se hace clic en el mapa o en la lista. Con un solo objetivo, el clic ya ejecuta la acción;
// con varios o con un área, se confirma con el botón.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CampaignView, Token } from '../../shared/types.ts';
import { AREA_LABEL, areaCells, tokensIn, type Area, type Point } from '../../shared/areas.ts';
import { distanceFeet, limited, sideOf } from '../../shared/turns.ts';
import { hitsWall, inSight } from '../../shared/vision.ts';
import { setAim } from '../lib/aim.ts';

const isEnemy = (a: Token | undefined, b: Token) => sideOf(b) !== (a ? sideOf(a) : 'aliado');

export default function AimPanel({ state, token, title, facts, text, max, limit: limitProp, friendly = false, self = false, area = null, why, verb, hint, onGo, onBack, children, noTarget, origin, aura = false, spot: onlySpot = false }: {
  state: CampaignView;
  token?: Token;
  title: string;
  facts?: string;
  text?: ReactNode;
  max: number; // alcance en pies
  limit?: number; // 0 = no necesita objetivo
  friendly?: boolean;
  self?: boolean;
  area?: Area | null;
  why?: string | null; // por qué no se puede ahora
  verb: string;
  /** Aviso por objetivo: ventaja, desventaja… */
  hint?: (t: Token) => { text: string; good?: boolean } | null;
  onGo: (ids: string[], at?: Point) => Promise<unknown> | void;
  onBack: () => void;
  children?: ReactNode; // controles extra (qué gasta, nivel del espacio…)
  noTarget?: ReactNode; // opciones secundarias
  origin?: { x: number; y: number; size: number }; // desde dónde se mide, si no es la ficha
  aura?: boolean; // sigue a quien la lanza: afecta a los enemigos, salvo los que se cambien a mano
  spot?: boolean; // solo importa el lugar (invocar, teletransportarse)
}) {
  const limit: number = limitProp ?? 1;
  const strict = !!token && limited(state, token);
  const [picked, setPicked] = useState<string[]>([]);
  const [skip, setSkip] = useState<string[]>([]); // dentro del área, pero a salvo
  const [spot, setSpot] = useState<Point | null>(null);
  const [far, setFar] = useState(false);
  const [busy, setBusy] = useState(false);
  const [openText, setOpenText] = useState(false);
  const single = limit === 1 && !area;

  // Área alrededor de uno mismo: no hay nada que colocar
  const onMe = !!area && area.from === 'yo' && area.shape === 'circulo' && !!token?.onMap;
  const at = onMe ? { x: token!.x + token!.size / 2, y: token!.y + token!.size / 2 } : spot;

  const rows = useMemo(
    () =>
      state.tokens
        .filter((t) => t.onMap && !t.prop && t.kind !== 'object' && (self || t.id !== token?.id) && (friendly || t.hp !== 0 || t.kind === 'pc'))
        .map((t) => {
          const d = token?.onMap ? distanceFeet(token, t, state.map.feetPerCell) : 0;
          const no = !strict || !token?.onMap || t.id === token.id ? null : d > max ? `faltan ${d - max} pies` : !inSight(state.map, token, t) ? 'hay una pared en medio' : null;
          return { t, d, no };
        })
        .sort((a, b) => Number(!!a.no) - Number(!!b.no) || Number(friendly === isEnemy(token, a.t)) - Number(friendly === isEnemy(token, b.t)) || a.d - b.d),
    [state.tokens, state.map, token, strict, max, friendly, self],
  );
  const inArea = useMemo(() => {
    if (!area || !at) return [];
    const cells = areaCells(area, area.from === 'yo' && token?.onMap ? token : null, at, state.map);
    // Lo que está al otro lado de una pared queda a cubierto
    const from = area.from === 'yo' && token?.onMap ? { x: token.x + token.size / 2, y: token.y + token.size / 2 } : at;
    return tokensIn(cells, state.tokens.filter((t) => t.onMap && !t.prop && t.kind !== 'object' && t.hp !== 0 && !(onMe && t.id === token?.id))).filter(
      (t) => !hitsWall(state.map.walls, from.x + 0.001, from.y + 0.001, t.x + t.size / 2, t.y + t.size / 2),
    );
  }, [area, at?.x, at?.y, state.tokens, state.map, token, onMe]); // eslint-disable-line react-hooks/exhaustive-deps
  const inside = (t: Token) => (!aura || isEnemy(token, t)) !== skip.includes(t.id);
  const hit = inArea.filter(inside);
  const ids = onlySpot ? [] : area ? hit.map((t) => t.id) : picked.filter((id) => rows.some((r) => r.t.id === id && !r.no)).slice(-limit);

  const go = async (list: string[], where?: Point) => {
    if (busy || why) return;
    setBusy(true);
    await onGo(aura ? skip.filter((id) => inArea.some((t) => t.id === id)) : list, where);
    setBusy(false);
  };
  const toggle = (id: string) => {
    if (area) return setSkip((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
    const r = rows.find((x) => x.t.id === id);
    if (!r || r.no) return;
    if (single) return void go([id]);
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id].slice(-limit)));
  };
  const place = (p: Point) => {
    if (!area || onMe) return;
    const tooFar = strict && area.from === 'punto' && !!token?.onMap && distanceFeet(origin ?? token, { x: Math.floor(p.x), y: Math.floor(p.y), size: 1 }, state.map.feetPerCell) > max;
    setFar(tooFar);
    if (tooFar) return;
    setSkip([]);
    setSpot(p);
  };

  // El mapa resalta a quién se puede elegir y avisa de los clics
  const fns = useRef({ toggle, place });
  fns.current = { toggle, place };
  const aiming = !why && limit > 0;
  const okKey = rows.filter((r) => !r.no).map((r) => r.t.id).join();
  useEffect(() => {
    if (!aiming) return setAim(null);
    setAim(
      { from: token?.id ?? null, max: strict ? max : 0, ok: new Set(okKey.split(',')), picked: ids, friendly, area: onMe ? { ...area!, from: 'yo' } : area, at },
      { pick: (id) => fns.current.toggle(id), place: (p) => fns.current.place(p) },
    );
  }, [aiming, okKey, ids.join(), token?.id, token?.x, token?.y, at?.x, at?.y, max, strict]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => setAim(null), []);

  // Escape cancela la puntería antes que nada más
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onBack();
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [onBack]);

  const near = rows.filter((r) => !r.no);
  const away = rows.filter((r) => r.no);
  const guide = why
    ? null
    : area
      ? onMe
        ? aura ? `Te rodea a ${area.feet} pies y se mueve contigo. Afecta a los enemigos: toca a alguien para cambiarlo` : `Alcanza ${area.feet} pies a tu alrededor`
        : !at
          ? onlySpot ? `Hacé clic en el mapa para elegir el lugar, hasta ${max} pies` : `Hacé clic en el mapa para ${area.from === 'yo' ? 'apuntar' : 'colocar'} el ${area.shape === 'linea' ? 'trazo' : AREA_LABEL[area.shape]} de ${area.feet} pies`
          : 'Hacé clic en otro lado para moverla'
      : limit === 0
        ? null
        : near.length
          ? `Hacé clic en ${single ? (friendly ? 'el objetivo' : 'el enemigo') : `hasta ${limit} objetivos`}, en el mapa o acá`
          : `Nadie al alcance (${max} pies)${away.length ? ': acercate' : ''}`;

  return (
    <div className="aim" role="group" aria-label={title}>
      <div className="aim-head">
        <button className="btn small ghost" onClick={onBack} title="Volver (Esc)">
          ← Volver
        </button>
        <div className="aim-title">
          <strong>{title}</strong> {facts && <span className="muted">{facts}</span>}
        </div>
        {children}
      </div>
      {text && (
        <div className={`aim-text ${openText ? 'open' : ''}`} onClick={() => setOpenText((v) => !v)} title={openText ? 'Clic para acortar' : 'Clic para leer todo'}>
          {text}
        </div>
      )}
      {why && <p className="aim-why">{why}</p>}
      {guide && <p className={`aim-guide ${!area && !near.length ? 'bad' : ''}`}>{far ? `Ese punto queda a más de ${max} pies` : guide}</p>}

      {!why && !area && limit > 0 && rows.length > 0 && (
        <div className="aim-list">
          {near.map(({ t, d }) => {
            const h = hint?.(t);
            const on = ids.includes(t.id);
            return (
              <button key={t.id} className={`aim-card ${isEnemy(token, t) ? 'foe' : 'ally'} ${on ? 'on' : ''}`} aria-pressed={single ? undefined : on} disabled={busy} onClick={() => toggle(t.id)}>
                <b>{t.name}</b>
                <small>{t.id === token?.id ? 'vos' : token?.onMap ? `${d} pies` : ''}</small>
                {h && <small className={h.good ? 'good' : 'bad'}>{h.text}</small>}
              </button>
            );
          })}
          {away.slice(0, 6).map(({ t, no }) => (
            <span key={t.id} className="aim-card far">
              <b>{t.name}</b>
              <small>{no}</small>
            </span>
          ))}
        </div>
      )}
      {!why && area && at && !onlySpot && (
        <div className="aim-list">
          {inArea.map((t) => {
            const out = !inside(t);
            return (
              <button key={t.id} className={`aim-card ${isEnemy(token, t) ? 'foe' : 'ally'} ${out ? '' : 'on'}`} aria-pressed={!out} title="Clic para incluirlo o dejarlo a salvo" onClick={() => toggle(t.id)}>
                <b>{t.name}</b>
                <small>{out ? 'a salvo' : isEnemy(token, t) ? 'adentro' : 'aliado adentro'}</small>
              </button>
            );
          })}
          {!inArea.length && <span className="muted">No hay nadie adentro.</span>}
        </div>
      )}

      <div className="aim-go">
        {noTarget}
        <span className="spacer" />
        {!single && (
          <button className="btn primary" disabled={busy || !!why || (limit > 0 && (area ? !at : !ids.length))} onClick={() => go(ids, area && at ? at : undefined)}>
            {verb}
            {limit > 0 && ids.length > 0 && !aura ? ` (${ids.length})` : ''}
          </button>
        )}
      </div>
    </div>
  );
}
