import { useState } from 'react';
import type { Character, CharSpell } from '../../shared/types.ts';
import { ABILITY_LABEL } from '../../shared/rules.ts';
import { norm, preparedLimit } from '../../shared/classes.ts';
import { SPELLS, spellAttack, spellDc, spellDice, spellOf, type Spell } from '../../shared/spells.ts';
import { formatMod } from '../../shared/dice.ts';

export interface KnownSpell {
  entry: CharSpell;
  spell: Spell;
  /** Los trucos y los que da la subclase están siempre listos. */
  ready: boolean;
}

export const knownSpells = (c: Pick<Character, 'spells'>): KnownSpell[] =>
  (c.spells ?? [])
    .flatMap((entry) => {
      const spell = spellOf(entry);
      return spell ? [{ entry, spell, ready: spell.level === 0 || !!entry.always || entry.prepared !== false }] : [];
    })
    .sort((a, b) => a.spell.level - b.spell.level || a.spell.name.localeCompare(b.spell.name));

const levelName = (n: number) => (n === 0 ? 'Trucos' : `Nivel ${n}`);
type Filter = 'todos' | 'si' | 'no';

/** Libro de conjuros: todos, preparados y sin preparar, por nivel. */
export default function SpellBook({ character: c, editable, onChange, onCast }: {
  character: Character;
  editable: boolean;
  onChange: (spells: CharSpell[]) => void;
  onCast?: (id: string) => void;
}) {
  const [filter, setFilter] = useState<Filter>('todos');
  const [query, setQuery] = useState('');
  const all = knownSpells(c);
  const counted = all.filter((k) => k.spell.level > 0 && k.ready && !k.entry.always).length;
  const limit = preparedLimit(c);
  const shown = all.filter((k) => (filter === 'todos' || (filter === 'si') === k.ready) && (!query || norm(k.spell.name).includes(norm(query))));
  const levels = [...new Set(shown.map((k) => k.spell.level))];
  const patch = (id: string, p: Partial<CharSpell>) => onChange((c.spells ?? []).map((s) => (s.id === id ? { ...s, ...p } : s)));
  const free = SPELLS.filter((s) => !(c.spells ?? []).some((k) => k.id === s.id)).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
  const tabs: [Filter, string, number][] = [
    ['todos', 'Todos', all.length],
    ['si', 'Preparados', all.filter((k) => k.ready).length],
    ['no', 'Sin preparar', all.filter((k) => !k.ready).length],
  ];

  return (
    <div className="spellbook">
      <div className="row gap wrap">
        <div className="qb-mode" role="group" aria-label="Filtrar conjuros">
          {tabs.map(([id, label, n]) => (
            <button key={id} className={filter === id ? 'on' : ''} aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {label} {n}
            </button>
          ))}
        </div>
        {all.length > 8 && <input className="sb-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar conjuro" aria-label="Buscar conjuro" />}
        {limit > 0 && (
          <span className={`muted small ${counted > limit ? 'error-text' : ''}`} title="No cuentan los trucos ni los que da la subclase">
            {counted} de {limit} preparados
          </span>
        )}
      </div>
      {!all.length && <p className="muted small">Sin conjuros.</p>}
      {all.length > 0 && !shown.length && <p className="muted small">Ninguno con ese filtro.</p>}
      {levels.map((lv) => (
        <section key={lv}>
          <h5>{levelName(lv)}</h5>
          {shown
            .filter((k) => k.spell.level === lv)
            .map(({ entry, spell: s, ready }) => (
              <details key={s.id} className={`sb-row ${ready ? '' : 'off'}`} style={{ ['--spell' as string]: s.color }}>
                <summary>
                  {lv === 0 || entry.always ? (
                    <span className="sb-fixed" title={lv === 0 ? 'Los trucos siempre están listos' : 'Siempre preparado por su subclase'}>
                      {lv === 0 ? '∞' : '★'}
                    </span>
                  ) : (
                    <input
                      type="checkbox"
                      checked={ready}
                      disabled={!editable}
                      title={ready ? 'Preparado' : 'Sin preparar'}
                      aria-label={`${s.name} preparado`}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => patch(s.id, { prepared: e.target.checked ? undefined : false })}
                    />
                  )}
                  <strong>{s.name}</strong>
                  <span className="muted">
                    {[s.time, s.range ? `${s.range} pies` : 'Personal', s.concentration && 'Conc.'].filter(Boolean).join(' · ')}
                  </span>
                </summary>
                <p>{s.text}</p>
                <p className="muted small">
                  {[
                    s.attack && `Ataque ${formatMod(spellAttack(c))}`,
                    s.save && `Salvación ${ABILITY_LABEL[s.save]} CD ${spellDc(c)}`,
                    s.damage && `${spellDice(s, s.level, c)} ${s.heal ? 'de curación' : (s.damageType ?? '')}`,
                    entry.always && 'Siempre preparado',
                    entry.note,
                    entry.data && 'Importado: revisa sus efectos',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <div className="row gap">
                  {onCast && ready && (
                    <button className="btn tiny primary" onClick={() => onCast(s.id)}>
                      Lanzar
                    </button>
                  )}
                  {editable && (
                    <button className="btn tiny ghost danger" onClick={() => onChange((c.spells ?? []).filter((x) => x.id !== s.id))}>
                      Quitar de la lista
                    </button>
                  )}
                </div>
              </details>
            ))}
        </section>
      ))}
      {editable && free.length > 0 && (
        <select value="" aria-label="Añadir conjuro" onChange={(e) => onChange([...(c.spells ?? []), { id: e.target.value }])}>
          <option value="">Añadir conjuro…</option>
          {[...new Set(free.map((s) => s.level))].map((lv) => (
            <optgroup key={lv} label={levelName(lv)}>
              {free
                .filter((s) => s.level === lv)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      )}
    </div>
  );
}
