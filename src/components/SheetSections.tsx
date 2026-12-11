// Secciones de la ficha que también usa el asistente de importación.
import { useState } from 'react';
import type { Ability, Character, CharFeature } from '../../shared/types.ts';
import { ABILITY_LABEL, ABILITY_NAME, skillBonus, SKILLS } from '../../shared/rules.ts';
import { classLevels, defaultSlots, norm, raceInfo, RACES } from '../../shared/classes.ts';
import { autoFeatures, FEATURES, featuresOf, type Feature } from '../../shared/features.ts';
import { COST_LABEL } from '../../shared/turns.ts';
import { formatMod } from '../../shared/dice.ts';
import { spellAttack, spellDc } from '../../shared/spells.ts';
import { CostMark } from './TurnTrack.tsx';
import { NumberField } from './ui.tsx';

type Set = (patch: Partial<Character>) => void;

/** Habilidades: clic en la marca para pasar de sin competencia a competente y a pericia. */
export function SkillEditor({ c, set, editable, onRoll }: { c: Character; set: Set; editable: boolean; onRoll?: (id: string) => void }) {
  const next = (n: number) => (n === 0 ? 1 : n === 1 ? 2 : 0);
  const word = (n: number) => (n >= 2 ? 'pericia' : n >= 1 ? 'competente' : n > 0 ? 'media competencia' : 'sin competencia');
  return (
    <div className="skills">
      {SKILLS.map((s) => {
        const n = c.skills?.[s.id] ?? 0;
        return (
          <div key={s.id} className={`skill ${n ? 'on' : ''}`}>
            <button
              className={`skill-mark p${Math.ceil(n)}`}
              disabled={!editable}
              title={`${word(n)}${editable ? '. Clic para cambiar' : ''}`}
              aria-label={`${s.name}: ${word(n)}`}
              onClick={() => set({ skills: { ...c.skills, [s.id]: next(n) } })}
            />
            <button className="skill-name" disabled={!onRoll} onClick={() => onRoll?.(s.id)} title={onRoll ? `Tirar ${s.name}` : undefined}>
              {s.name} <small>{ABILITY_LABEL[s.ability]}</small>
              <b>{formatMod(skillBonus(c, s.id))}</b>
            </button>
          </div>
        );
      })}
    </div>
  );
}

const keep = (f: Feature): CharFeature => ({ name: f.name, source: f.source, text: f.text });

/** Rasgos de la ficha y biblioteca completa para agregar más. */
export function FeatureEditor({ c, set, editable }: { c: Character; set: Set; editable: boolean }) {
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');
  const [source, setSource] = useState('mios');
  const [own, setOwn] = useState<CharFeature | null>(null);
  const mine = featuresOf(c);
  const have = new Set(mine.map((f) => f.id));
  const groups = [...new Set(mine.map((f) => f.source || 'Otros'))];
  // Al tocar la lista se congela: hasta entonces sigue a la clase, el nivel y la raza
  const list = (): CharFeature[] => c.features ?? autoFeatures(c);
  const add = (f: CharFeature) => set({ features: [...list(), f] });
  const remove = (f: Feature) => {
    const kept = list().filter((x) => norm(x.name) !== f.id);
    // Un rasgo importado puede abrirse en varios: se quita solo el elegido
    set({ features: kept.length < list().length ? kept : mine.filter((x) => x.id !== f.id).map(keep) });
  };

  const classes = classLevels(c).map((x) => x.name);
  const race = raceInfo(c.race);
  const library = [
    ...FEATURES.map((f) => ({ name: f.name, source: f.source, level: f.level, text: f.text, cost: f.cost })),
    ...RACES.flatMap((r) => r.traits.map(([name, text]) => ({ name, source: r.name, level: 0, text, cost: undefined }))),
  ];
  const sources = [...new Set(library.map((f) => f.source))];
  const relevant = (s: string) => classes.includes(norm(s)) || s === race?.name || norm(s) === norm(c.subclass ?? '');
  const q = norm(query);
  const found = library
    .filter((f) => (q ? norm(`${f.name} ${f.text} ${f.source}`).includes(q) : source === 'mios' ? relevant(f.source) : f.source === source))
    .filter((f, i, a) => a.findIndex((x) => x.name === f.name && x.source === f.source) === i);

  return (
    <div className="feat-editor">
      {!mine.length && <p className="muted small">Sin rasgos. Elige raza, clase y nivel para que aparezcan los suyos.</p>}
      {groups.map((g) => (
        <section key={g}>
          <h5>{g}</h5>
          {mine
            .filter((f) => (f.source || 'Otros') === g)
            .map((f) => (
              <details key={f.id} className="feat">
                <summary>
                  {f.cost ? <CostMark cost={f.cost} /> : <i className="feat-dot" />}
                  <strong>{f.name}</strong>
                  <span className="muted">{f.cost ? COST_LABEL[f.cost] : 'Pasivo'}</span>
                </summary>
                <p>{f.text || 'Sin descripción.'}</p>
                {editable && (
                  <button className="btn tiny ghost danger" onClick={() => remove(f)}>
                    Quitar
                  </button>
                )}
              </details>
            ))}
        </section>
      ))}
      {editable && (
        <div className="row gap wrap">
          <button className="btn small" onClick={() => setAdding(!adding)} aria-expanded={adding}>
            {adding ? 'Cerrar biblioteca' : 'Añadir rasgos…'}
          </button>
          <button className="btn small ghost" onClick={() => setOwn(own ? null : { name: '', text: '', source: 'Propio' })} aria-expanded={!!own}>
            Escribir uno propio
          </button>
          {c.features && (
            <button className="btn small ghost" title="Vuelve a los rasgos de su clase, nivel y raza" onClick={() => set({ features: undefined })}>
              Usar los de su clase y raza
            </button>
          )}
        </div>
      )}
      {own && (
        <div className="feat-own">
          <input value={own.name} maxLength={80} onChange={(e) => setOwn({ ...own, name: e.target.value })} placeholder="Nombre del rasgo" aria-label="Nombre del rasgo" />
          <textarea rows={3} value={own.text} onChange={(e) => setOwn({ ...own, text: e.target.value })} placeholder="Qué hace. Si dice «como acción adicional», la barra la gasta al usarlo." aria-label="Descripción del rasgo" />
          <button
            className="btn small primary"
            disabled={!own.name.trim() || have.has(norm(own.name))}
            onClick={() => {
              add({ ...own, name: own.name.trim() });
              setOwn(null);
            }}
          >
            Añadir
          </button>
        </div>
      )}
      {adding && (
        <div className="feat-library">
          <div className="row gap wrap">
            <input className="sb-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Buscar entre ${library.length} rasgos`} aria-label="Buscar rasgos" />
            <select value={source} onChange={(e) => setSource(e.target.value)} disabled={!!q} aria-label="Origen">
              <option value="mios">De su clase y raza</option>
              {sources.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="feat-results">
            {!found.length && <p className="muted small">Nada con esa búsqueda.</p>}
            {found.slice(0, 120).map((f) => (
              <button key={`${f.source}:${f.name}`} className="pick" disabled={have.has(norm(f.name))} onClick={() => add({ name: f.name, source: f.source })} title={f.text}>
                {f.cost ? <CostMark cost={f.cost} /> : <i className="feat-dot" />}
                <span>
                  {f.name}
                  <small className="muted">
                    {f.source}
                    {f.level > 1 ? ` · nivel ${f.level}` : ''}
                  </small>
                </span>
                <span className="muted small">{have.has(norm(f.name)) ? 'Lo tiene' : 'Añadir'}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Característica de lanzamiento, máximo de preparados y espacios por nivel. */
export function SlotEditor({ c, set, editable }: { c: Character; set: Set; editable: boolean }) {
  const auto = defaultSlots(c);
  const top = Math.min(9, Math.max(1, ...(c.slots ?? []).map((n, i) => (n > 0 ? i + 2 : 1))));
  const differs = auto.some((n, i) => n !== (c.slots?.[i] ?? 0));
  return (
    <>
      <div className="row gap wrap small-fields">
        <label>
          Característica
          <select value={c.spellAbility ?? 'int'} disabled={!editable} onChange={(e) => set({ spellAbility: e.target.value as Ability })}>
            {(['int', 'wis', 'cha'] as Ability[]).map((a) => (
              <option key={a} value={a}>
                {ABILITY_NAME[a]}
              </option>
            ))}
          </select>
        </label>
        <label title="0 = se calcula con la clase y el nivel">
          Preparados
          <NumberField value={c.preparedMax ?? 0} min={0} max={60} onChange={(n) => set({ preparedMax: Math.max(0, n) || undefined })} />
        </label>
        {Array.from({ length: top }, (_, i) => (
          <label key={i} title={`Espacios de nivel ${i + 1}`}>
            Nv. {i + 1}
            <NumberField value={c.slots?.[i] ?? 0} min={0} max={9} onChange={(n) => set({ slots: Array.from({ length: 9 }, (_, j) => (j === i ? Math.max(0, Math.min(9, n)) : (c.slots?.[j] ?? 0))) })} />
          </label>
        ))}
      </div>
      <p className="muted small">
        CD {spellDc(c)} · Ataque {formatMod(spellAttack(c))}.{' '}
        {editable && auto.length > 0 && differs && (
          <button className="link" onClick={() => set({ slots: auto })}>
            Poner los espacios de su nivel ({auto.filter(Boolean).join('/')})
          </button>
        )}
      </p>
    </>
  );
}
