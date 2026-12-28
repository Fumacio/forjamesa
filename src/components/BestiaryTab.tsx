import { useMemo, useState } from 'react';
import type { CampaignView, Monster, MonsterAction } from '../../shared/types.ts';
import { ABILITIES } from '../../shared/types.ts';
import { ABILITY_LABEL, abilityMod, defaultAbilities, SIZE_CELLS } from '../../shared/rules.ts';
import { crValue, MONSTER_ALIAS, SRD_MONSTERS } from '../../shared/srd.ts';
import { norm } from '../../shared/classes.ts';
import { formatMod } from '../../shared/dice.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { Icon, Modal, monsterIcon, NumberField } from './ui.tsx';
import { ask } from '../lib/dialogs.tsx';
import { startTokenDrag } from '../lib/tokenDrag.ts';
import Encounters, { addTo, type Draft } from './Encounters.tsx';
import { isPrivateRoll } from '../lib/rollPrefs.ts';

const SIZES: Monster['size'][] = ['Diminuto', 'Pequeño', 'Mediano', 'Grande', 'Enorme', 'Gargantuesco'];

// Tramos de valor de desafío, en vez de un tope: se busca «algo para nivel 5», no «todo hasta 5»
const CR_BANDS: [string, number, number][] = [
  ['Cualquier VD', 0, 30], ['VD 0 a 1/2', 0, 0.5], ['VD 1 a 2', 1, 2], ['VD 3 a 5', 3, 5], ['VD 6 a 10', 6, 10], ['VD 11 a 16', 11, 16], ['VD 17 o más', 17, 30],
];
const KINDS = ['Aberración', 'Autómata', 'Bestia', 'Celestial', 'Cieno', 'Dragón', 'Elemental', 'Feérico', 'Gigante', 'Humanoide', 'Infernal', 'Monstruosidad', 'No muerto', 'Planta'];

/** Acciones, reacciones y acciones legendarias, cada grupo con su título. */
function sections(list: MonsterAction[]): [string, MonsterAction[]][] {
  const of = (a: MonsterAction) => (/\(legendaria/.test(a.name) ? 'Acciones legendarias' : /reacci[oó]n\)/i.test(a.name) ? 'Reacciones' : 'Acciones');
  return ['Acciones', 'Reacciones', 'Acciones legendarias'].map((t) => [t, list.filter((a) => of(a) === t)] as [string, MonsterAction[]]).filter(([, l]) => l.length);
}

/** Rasgos: uno por línea, con el nombre destacado y los conjuros separados por nivel. */
function Traits({ text }: { text: string }) {
  return (
    <>
      {text.split('\n').filter(Boolean).map((line, i) => {
        const [first, ...levels] = line.split(/ (?=Nivel \d \(|A voluntad(?: \([^)]*\))?: |\d\/día(?: cada uno)?: )/);
        const cut = /^([^.:]{3,70})([.:]) ?(.*)$/s.exec(first);
        return (
          <p key={i}>
            {cut ? (
              <>
                <b>{cut[1]}{cut[2]}</b> {cut[3]}
              </>
            ) : first}
            {levels.map((l, j) => (
              <span key={j} className="sb-spells">{l}</span>
            ))}
          </p>
        );
      })}
    </>
  );
}

export default function BestiaryTab({ state, dispatch, onGoToTable }: { state: CampaignView; dispatch: Dispatch; onGoToTable: () => void }) {
  const [q, setQ] = useState('');
  const [band, setBand] = useState(0);
  const [kind, setKind] = useState('');
  const [selectedId, setSelectedId] = useState<string>(SRD_MONSTERS[0].id);
  const [count, setCount] = useState(1);
  const [hidden, setHidden] = useState(false);
  const [editing, setEditing] = useState<Monster | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);

  const all = useMemo(() => [...state.monsters, ...SRD_MONSTERS], [state.monsters]);
  const filtered = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean);
    const [, lo, hi] = CR_BANDS[band];
    return all
      .filter((m) => {
        const text = norm(`${m.name} ${m.type} ${MONSTER_ALIAS[m.id] ?? ''}`);
        const cr = crValue(m.cr);
        return cr >= lo && cr <= hi && words.every((w) => text.includes(w)) && (!kind || norm(m.type).includes(norm(kind)));
      })
      // Primero las que empiezan por lo escrito: «ent» debe dar el ent antes que la serpiente
      .sort((a, b) => (words.length ? Number(norm(b.name).startsWith(words[0])) - Number(norm(a.name).startsWith(words[0])) : 0) || crValue(a.cr) - crValue(b.cr) || a.name.localeCompare(b.name));
  }, [all, q, band, kind]);
  const sel = all.find((m) => m.id === selectedId);

  const add = async () => {
    if (!sel) return;
    if (await dispatch({ type: 'token/addMonster', monsterId: sel.id, count, hidden })) onGoToTable();
  };

  return (
    <div className="split">
      <aside className="list-pane">
        <div className="panel-head">
          <h3>Bestiario</h3>
          <span className="spacer" />
          <button
            className="btn small primary"
            onClick={() =>
              setEditing({
                id: '', name: '', size: 'Mediano', type: 'Humanoide', ac: 12, hp: 11, hpFormula: '2d8+2', speed: '9 m',
                abilities: defaultAbilities(), cr: '1/4', xp: 50, traits: '', actions: [{ name: 'Ataque', text: '', toHit: 4, damage: '1d6+2' }],
              })
            }
          >
            Crear criatura
          </button>
        </div>
        <Encounters {...{ state, dispatch, all, draft, setDraft }} />
        <div className="filters">
          <input type="search" placeholder={`Buscar entre ${all.length} criaturas…`} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar criatura" />
          <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Tipo de criatura">
            <option value="">Cualquier tipo</option>
            {KINDS.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <select value={band} onChange={(e) => setBand(Number(e.target.value))} aria-label="Valor de desafío">
            {CR_BANDS.map(([label], i) => (
              <option key={label} value={i}>{label}</option>
            ))}
          </select>
        </div>
        {!filtered.length && (
          <p className="muted small pad">
            Ninguna criatura coincide.{' '}
            <button className="link-btn" onClick={() => { setQ(''); setKind(''); setBand(0); }}>Quitar filtros</button>
          </p>
        )}
        {filtered.map((m) => (
          <button
            key={m.id}
            className={`list-item grab ${m.id === selectedId ? 'active' : ''}`}
            title="Arrástralo al mapa para ponerlo en la mesa"
            onClick={() => setSelectedId(m.id)}
            onPointerDown={(e) => startTokenDrag(e, { kind: 'monster', id: m.id, name: m.name, size: SIZE_CELLS[m.size] ?? 1, hidden: m.id === selectedId && hidden })}
          >
            <span className="cr-badge" title={`Valor de desafío ${m.cr}`}>
              <Icon name={monsterIcon(m.id, m.name)} size={24} />
              <b>{m.cr}</b>
            </span>
            <div>
              <strong>{m.name}</strong>
              {m.custom && <span className="pill tiny-pill">propio</span>}
              <div className="muted small">
                {m.size} · {m.type}
              </div>
            </div>
            <span className="muted small">{m.xp.toLocaleString('es')} PX</span>
          </button>
        ))}
      </aside>

      <section className="detail-pane" key={selectedId}>
        {sel ? (
          <div className="statblock">
            <div className="statblock-head">
              <Icon name={monsterIcon(sel.id, sel.name)} size={64} />
              <div>
                <h2>{sel.name}</h2>
                <p className="muted">
                  {sel.type} {sel.size.toLowerCase()} · VD {sel.cr} ({sel.xp.toLocaleString('es')} PX)
                </p>
              </div>
              <span className="spacer" />
              {sel.custom && (
                <>
                  <button className="btn small ghost" onClick={() => setEditing(sel)}>
                    Editar
                  </button>
                  <button
                    className="btn small ghost danger"
                    onClick={async () => (await ask(`¿Eliminar ${sel.name} del bestiario?`, { confirm: 'Eliminar', danger: true })) && dispatch({ type: 'monster/delete', id: sel.id })}
                  >
                    Eliminar
                  </button>
                </>
              )}
            </div>
            <hr />
            <p>
              <b>Clase de armadura</b> {sel.ac}
              <br />
              <b>Puntos de golpe</b> {sel.hp} ({sel.hpFormula})
              <br />
              <b>Velocidad</b> {sel.speed}
            </p>
            <div className="sb-abilities">
              {ABILITIES.map((a) => (
                <div key={a}>
                  <b>{ABILITY_LABEL[a]}</b>
                  <span>
                    {sel.abilities[a]} ({formatMod(abilityMod(sel.abilities[a]))})
                  </span>
                </div>
              ))}
            </div>
            {sel.traits && (
              <>
                <hr />
                <Traits text={sel.traits} />
              </>
            )}
            {sections(sel.actions).map(([title, list]) => (
              <div key={title}>
            <h4>{title}</h4>
            {list.map((a) => (
              <p key={a.name} className="sb-action">
                <b>{a.name.replace(/ \((?:reacción|legendaria)\)$/, '').replace('(legendaria, ', '(')}.</b> {a.toHit !== undefined && <>Ataque {formatMod(a.toHit)} al impacto. </>}
                {a.damage && !/\d\)? de daño/.test(a.text) && <>Daño {a.damage}. </>}
                {a.text}
                <span className="sb-roll">
                  {a.toHit !== undefined && (
                    <button className="btn tiny" onClick={() => dispatch({ type: 'chat/roll', expression: `1d20${formatMod(a.toHit!)}`, label: `${sel.name}: ${a.name}`, whisper: isPrivateRoll() })}>
                      <Icon name="d20" size={14} /> Ataque
                    </button>
                  )}
                  {a.damage && (
                    <button className="btn tiny" onClick={() => dispatch({ type: 'chat/roll', expression: a.damage!, label: `${sel.name}: ${a.name} (daño)`, whisper: isPrivateRoll() })}>
                      Daño
                    </button>
                  )}
                </span>
              </p>
            ))}
              </div>
            ))}
            <div className="add-box">
              <label className="inline">
                Cantidad
                <NumberField value={count} min={1} max={20} onChange={(n) => setCount(Math.max(1, Math.min(20, n)))} />
              </label>
              <label className="check">
                <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} /> Ocultos a los jugadores
              </label>
              <button className="btn primary" onClick={add}>
                <Icon name="espadas" size={16} /> Añadir al combate
              </button>
              <button className="btn" onClick={() => setDraft(addTo(draft ?? { id: '', name: `Encuentro ${(state.encounters?.length ?? 0) + 1}`, items: [] }, sel.id, count, hidden))} title="Lo suma a un encuentro para guardarlo y usarlo después">
                Añadir al encuentro
              </button>
            </div>
            <p className="muted small">Los PG de cada criatura se tiran al añadirla ({sel.hpFormula}).</p>
          </div>
        ) : (
          <div className="empty-detail muted">Elige una criatura.</div>
        )}
      </section>

      {editing && (
        <MonsterEditor
          monster={editing}
          onClose={() => setEditing(null)}
          onSave={async (m) => {
            if (await dispatch({ type: 'monster/upsert', monster: m })) setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function MonsterEditor({ monster, onClose, onSave }: { monster: Monster; onClose: () => void; onSave: (m: Monster) => void }) {
  const [m, setM] = useState(monster);
  return (
    <Modal title={monster.id ? `Editar ${monster.name}` : 'Nueva criatura'} onClose={onClose} wide>
      <form
        className="form-grid four"
        onSubmit={(e) => {
          e.preventDefault();
          onSave(m);
        }}
      >
        <label className="span2">
          Nombre
          <input required value={m.name} onChange={(e) => setM({ ...m, name: e.target.value })} />
        </label>
        <label>
          Tamaño
          <select value={m.size} onChange={(e) => setM({ ...m, size: e.target.value as Monster['size'] })}>
            {SIZES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Tipo
          <input value={m.type} onChange={(e) => setM({ ...m, type: e.target.value })} />
        </label>
        <label>
          CA
          <NumberField value={m.ac} onChange={(n) => setM({ ...m, ac: n })} />
        </label>
        <label>
          PG medios
          <NumberField value={m.hp} onChange={(n) => setM({ ...m, hp: n })} />
        </label>
        <label>
          Fórmula PG
          <input value={m.hpFormula} onChange={(e) => setM({ ...m, hpFormula: e.target.value })} />
        </label>
        <label>
          Velocidad
          <input value={m.speed} onChange={(e) => setM({ ...m, speed: e.target.value })} />
        </label>
        <label>
          VD
          <input value={m.cr} onChange={(e) => setM({ ...m, cr: e.target.value })} />
        </label>
        <label>
          PX
          <NumberField value={m.xp} onChange={(n) => setM({ ...m, xp: n })} />
        </label>
        {ABILITIES.map((a) => (
          <label key={a}>
            {ABILITY_LABEL[a]}
            <NumberField value={m.abilities[a]} onChange={(n) => setM({ ...m, abilities: { ...m.abilities, [a]: n } })} />
          </label>
        ))}
        <label className="span4">
          Rasgos
          <textarea rows={2} value={m.traits} onChange={(e) => setM({ ...m, traits: e.target.value })} />
        </label>
        <div className="span4">
          <div className="panel-head">
            <h4>Acciones</h4>
            <span className="spacer" />
            <button type="button" className="btn tiny" onClick={() => setM({ ...m, actions: [...m.actions, { name: 'Nueva acción', text: '' }] })}>
              Añadir acción
            </button>
          </div>
          {m.actions.map((a, i) => {
            const upd = (patch: Partial<typeof a>) => setM({ ...m, actions: m.actions.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
            return (
              <div key={i} className="action-edit">
                <input value={a.name} onChange={(e) => upd({ name: e.target.value })} placeholder="Nombre" />
                <input
                  type="number"
                  value={a.toHit ?? ''}
                  onChange={(e) => upd({ toHit: e.target.value === '' ? undefined : Number(e.target.value) })}
                  placeholder="Ataque"
                  className="num"
                />
                <input value={a.damage ?? ''} onChange={(e) => upd({ damage: e.target.value || undefined })} placeholder="Daño (1d8+2)" />
                <input value={a.text} onChange={(e) => upd({ text: e.target.value })} placeholder="Descripción" className="grow" />
                <button type="button" className="btn tiny ghost" onClick={() => setM({ ...m, actions: m.actions.filter((_, j) => j !== i) })}>
                  ✕
                </button>
              </div>
            );
          })}
        </div>
        <button className="btn primary span4">Guardar criatura</button>
      </form>
    </Modal>
  );
}
