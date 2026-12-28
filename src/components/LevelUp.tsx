// Asistente de subida de nivel: solo pregunta lo que toca en ese nivel y muestra cómo queda la ficha antes de confirmar.
import { useState, type ReactNode } from 'react';
import type { Ability, Character } from '../../shared/types.ts';
import { ABILITY_LABEL, SKILLS } from '../../shared/rules.ts';
import { CLASS_BY_ID, classLevels } from '../../shared/classes.ts';
import { applyLevel, classChoices, FEATS, freshFeatures, HALF_FEATS, INVOCATIONS, learnable, METAMAGIC, PACTS, planLevel, type LevelChoice, type Option } from '../../shared/leveling.ts';
import { SPELL_BY_ID } from '../../shared/spells.ts';
import { Modal } from './ui.tsx';

const ABILITY_IDS: Ability[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

function Picks({ options, picked, max, onChange }: { options: Option[]; picked: string[]; max: number; onChange: (v: string[]) => void }) {
  return (
    <div className="lv-picks">
      {options.map((o) => {
        const on = picked.includes(o.name);
        return (
          <label key={o.name} className={`lv-pick ${on ? 'on' : ''}`}>
            <input
              type={max === 1 ? 'radio' : 'checkbox'}
              checked={on}
              disabled={!on && max > 1 && picked.length >= max}
              onChange={() => onChange(max === 1 ? [o.name] : on ? picked.filter((x) => x !== o.name) : [...picked, o.name])}
            />
            <span>
              <b>{o.name}</b> <span className="muted small">{o.text}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
}

/** Lista con una salida para escribir algo que no está. */
function Choose({ options, value, onChange, label }: { options: string[]; value: string; onChange: (v: string) => void; label: string }) {
  const [own, setOwn] = useState(false);
  return (
    <>
      <select
        value={own ? '*' : value}
        aria-label={label}
        onChange={(e) => {
          setOwn(e.target.value === '*');
          onChange(e.target.value === '*' ? '' : e.target.value);
        }}
      >
        <option value="">Elegir…</option>
        {options.map((s) => (
          <option key={s}>{s}</option>
        ))}
        <option value="*">Otra…</option>
      </select>
      {own && <input value={value} onChange={(e) => onChange(e.target.value)} placeholder="Escríbela" maxLength={60} aria-label={`${label} propia`} />}
    </>
  );
}

const Step = ({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) => (
  <section>
    <h4>{title}</h4>
    {hint && <p className="muted small">{hint}</p>}
    {children}
  </section>
);

export function LevelUp({ c, onApply, onClose }: { c: Character; onApply: (p: Partial<Character>) => void; onClose: () => void }) {
  const { own, others } = classChoices(c);
  const [cls, setCls] = useState(own[0]);
  const [o, setO] = useState<LevelChoice>({});
  const [useRoll, setUseRoll] = useState(false);
  const [useFeat, setUseFeat] = useState(false);
  const [find, setFind] = useState('');
  const [all, setAll] = useState(false);
  if (c.level >= 20)
    return (
      <Modal title={`Subir de nivel a ${c.name}`} onClose={onClose}>
        <p>Ya está en el nivel 20.</p>
      </Modal>
    );

  const p = planLevel(c, cls);
  const put = (patch: Partial<LevelChoice>) => setO((x) => ({ ...x, ...patch }));
  const boost = o.boost ?? [];
  const setBoost = (i: number, a: string) => {
    const next = [boost[0], boost[1]];
    next[i] = (a || undefined) as Ability;
    put({ boost: next });
  };
  const half = o.feat ? HALF_FEATS[o.feat.name] : undefined;
  const choice: LevelChoice = { ...o, roll: useRoll ? o.roll : undefined, boost: boost.filter(Boolean), feat: useFeat ? o.feat : undefined };
  const { patch, changes } = applyLevel(c, p, choice);
  const fresh = freshFeatures(c, p, o.subclass);

  const has = new Set((c.features ?? []).map((f) => f.name));
  const spells = learnable(c, p, all);
  const chosen = (o.spells ?? []).flatMap((id) => SPELL_BY_ID.get(id) ?? []);
  const nCantrips = chosen.filter((s) => s.level === 0).length;
  const nSpells = chosen.length - nCantrips;
  const text = find.trim().toLowerCase();
  const shown = spells.filter((s) => (s.level === 0 ? p.cantrips > 0 : p.spells > 0 || p.prepares) && (!text || s.name.toLowerCase().includes(text)));
  const canSwap = ['bardo', 'brujo', 'explorador', 'hechicero'].includes(p.cls) && !p.isNew;
  const spellCap = p.spells + (o.forget ? 1 : 0);
  const teaches = p.spellLevel > 0 && (p.cantrips > 0 || p.spells > 0 || p.prepares || canSwap);

  // Lo que falta elegir; se avisa, pero no se bloquea: la mesa puede tener sus propias reglas
  const todo = [
    useRoll && o.roll === undefined && 'tirar los PG',
    p.subclass && !o.subclass?.trim() && 'la subclase',
    p.asi && (useFeat ? !o.feat?.name.trim() || (half && !o.feat?.ability) : choice.boost!.length < 2) && (useFeat ? 'la dote' : 'las mejoras de característica'),
    p.style && !o.style && 'el estilo de combate',
    p.expertise > (o.expertise?.length ?? 0) && 'la pericia',
    p.invocations > (o.invocations?.length ?? 0) && 'las invocaciones',
    p.metamagic > (o.metamagic?.length ?? 0) && 'la metamagia',
    p.pact && !o.pact && 'el pacto',
    p.cantrips > nCantrips && 'trucos',
    spellCap > nSpells && 'conjuros',
  ].filter(Boolean);

  return (
    <Modal wide title={`${c.name} sube al nivel ${p.level}`} onClose={onClose}>
      <div className="levelup">
        <Step title="Clase">
          <select
            value={cls}
            aria-label="Clase que sube"
            onChange={(e) => {
              setCls(e.target.value);
              setO({});
              setUseRoll(false);
              setUseFeat(false);
            }}
          >
            {own.map((id) => (
              <option key={id} value={id}>
                {CLASS_BY_ID.get(id)?.name ?? (c.className || 'Aventurero')} {classLevels(c).find((x) => x.name === id)?.level ?? c.level} → {(classLevels(c).find((x) => x.name === id)?.level ?? c.level) + 1}
              </option>
            ))}
            {own[0] !== '' && (
              <optgroup label="Multiclase">
                {others.map((id) => (
                  <option key={id} value={id}>
                    {CLASS_BY_ID.get(id)?.name} 1
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          {p.missing.length > 0 && <p className="small lv-warn">Por reglamento le falta {p.missing.join('; ')}. Consúltalo con el DM.</p>}
        </Step>

        <Step title="Puntos de golpe">
          <div className="row gap wrap">
            <label className="check">
              <input type="radio" checked={!useRoll} onChange={() => setUseRoll(false)} /> Promedio ({Math.floor(p.hitDie / 2) + 1})
            </label>
            <label className="check">
              <input type="radio" checked={useRoll} onChange={() => setUseRoll(true)} /> Tirar 1d{p.hitDie}
            </label>
            {useRoll && (
              <button className="btn small" disabled={o.roll !== undefined} onClick={() => put({ roll: 1 + Math.floor(Math.random() * p.hitDie) })}>
                {o.roll === undefined ? 'Tirar' : `Salió ${o.roll}`}
              </button>
            )}
          </div>
        </Step>

        {p.subclass && (
          <Step title="Subclase">
            <div className="row gap wrap">
              <Choose key={cls} label="Subclase" options={p.subclass} value={o.subclass ?? ''} onChange={(subclass) => put({ subclass })} />
            </div>
          </Step>
        )}

        {p.asi && (
          <Step title="Mejora de característica o dote">
            <div className="row gap wrap">
              <label className="check">
                <input type="radio" checked={!useFeat} onChange={() => setUseFeat(false)} /> Dos +1
              </label>
              <label className="check">
                <input type="radio" checked={useFeat} onChange={() => setUseFeat(true)} /> Una dote
              </label>
            </div>
            <div className="row gap wrap">
              {useFeat ? (
                <>
                  <Choose label="Dote" options={FEATS.filter((f) => !has.has(f.name)).map((f) => f.name)} value={o.feat?.name ?? ''} onChange={(name) => put({ feat: { name } })} />
                  {half && (
                    <select value={o.feat?.ability ?? ''} onChange={(e) => put({ feat: { name: o.feat!.name, ability: (e.target.value || undefined) as Ability } })} aria-label="Característica de la dote">
                      <option value="">+1 a…</option>
                      {half.map((a) => (
                        <option key={a} value={a}>
                          {ABILITY_LABEL[a]} ({c.abilities[a]})
                        </option>
                      ))}
                    </select>
                  )}
                </>
              ) : (
                [0, 1].map((i) => (
                  <select key={i} value={boost[i] ?? ''} onChange={(e) => setBoost(i, e.target.value)} aria-label={`Mejora ${i + 1}`}>
                    <option value="">+1 a…</option>
                    {ABILITY_IDS.map((a) => (
                      <option key={a} value={a} disabled={c.abilities[a] + (boost[1 - i] === a ? 1 : 0) >= 20}>
                        {ABILITY_LABEL[a]} ({c.abilities[a]})
                      </option>
                    ))}
                  </select>
                ))
              )}
            </div>
            {useFeat && <p className="small">{FEATS.find((f) => f.name === o.feat?.name)?.text}</p>}
          </Step>
        )}

        {p.style && (
          <Step title="Estilo de combate">
            <Picks options={p.style} picked={o.style ? [o.style] : []} max={1} onChange={([style]) => put({ style })} />
          </Step>
        )}
        {p.expertise > 0 && (
          <Step title={`Pericia (${o.expertise?.length ?? 0} de ${p.expertise})`} hint="Duplica la competencia en habilidades que ya domina.">
            <Picks options={SKILLS.filter((s) => c.skills?.[s.id] === 1).map((s) => ({ name: s.name, text: '' }))} picked={(o.expertise ?? []).map((id) => SKILLS.find((s) => s.id === id)!.name)} max={p.expertise} onChange={(v) => put({ expertise: v.map((n) => SKILLS.find((s) => s.name === n)!.id) })} />
          </Step>
        )}
        {p.pact && (
          <Step title="Don del pacto">
            <Picks options={PACTS} picked={o.pact ? [o.pact] : []} max={1} onChange={([pact]) => put({ pact })} />
          </Step>
        )}
        {p.invocations > 0 && (
          <Step title={`Invocaciones (${o.invocations?.length ?? 0} de ${p.invocations})`}>
            <Picks options={INVOCATIONS.filter((x) => !has.has(x.name) && (x.min ?? 0) <= p.clsLevel)} picked={o.invocations ?? []} max={p.invocations} onChange={(invocations) => put({ invocations })} />
          </Step>
        )}
        {p.metamagic > 0 && (
          <Step title={`Metamagia (${o.metamagic?.length ?? 0} de ${p.metamagic})`}>
            <Picks options={METAMAGIC.filter((x) => !has.has(x.name))} picked={o.metamagic ?? []} max={p.metamagic} onChange={(metamagic) => put({ metamagic })} />
          </Step>
        )}

        {teaches && (
          <Step
            title="Conjuros nuevos"
            hint={[p.cantrips > 0 && `Trucos: ${nCantrips} de ${p.cantrips}`, spellCap > 0 && `Conjuros: ${nSpells} de ${spellCap}`, p.prepares && 'Prepara de toda su lista: añade los que quiera tener a mano'].filter(Boolean).join(' · ')}
          >
            {canSwap && (
              <label className="inline small">
                Cambiar uno conocido
                <select value={o.forget ?? ''} onChange={(e) => put({ forget: e.target.value || undefined, spells: [] })}>
                  <option value="">No</option>
                  {(c.spells ?? []).flatMap((s) => SPELL_BY_ID.get(s.id) ?? []).filter((s) => s.level > 0).map((s) => (
                    <option key={s.id} value={s.id}>
                      Olvida {s.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="row gap wrap">
              <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Buscar conjuro" aria-label="Buscar conjuro" />
              <label className="check small">
                <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> De cualquier clase
              </label>
            </div>
            <div className="lv-picks lv-spells">
              {shown.map((s) => {
                const on = !!o.spells?.includes(s.id);
                const full = s.level === 0 ? nCantrips >= p.cantrips : !p.prepares && nSpells >= spellCap;
                return (
                  <label key={s.id} className={`lv-pick ${on ? 'on' : ''}`}>
                    <input type="checkbox" checked={on} disabled={!on && full} onChange={() => put({ spells: on ? o.spells!.filter((x) => x !== s.id) : [...(o.spells ?? []), s.id] })} />
                    <span>
                      <b>{s.name}</b> <span className="muted small">{s.level ? `nivel ${s.level}` : 'truco'}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </Step>
        )}

        {fresh.length > 0 && (
          <Step title="Rasgos nuevos">
            <ul className="small">
              {fresh.map((f) => (
                <li key={f.name}>
                  <b>{f.name}</b> <span className="muted">({f.source})</span> {f.text}
                </li>
              ))}
            </ul>
          </Step>
        )}
        <Step title="Cómo queda">
          <ul className="small">
            {changes.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </Step>

        <div className="row gap wrap lv-foot">
          <span className="small lv-warn spacer">{todo.length > 0 && `Falta elegir: ${todo.join(', ')}.`}</span>
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="btn primary"
            disabled={useRoll && o.roll === undefined}
            onClick={() => {
              onApply(patch);
              onClose();
            }}
          >
            Subir a nivel {p.level}
          </button>
        </div>
      </div>
    </Modal>
  );
}
