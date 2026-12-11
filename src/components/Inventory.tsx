// Inventario y monedas de un personaje, el botín del grupo y el asistente para subir de nivel.
import { useState } from 'react';
import type { Ability, CampaignView, Character, Coins, Item } from '../../shared/types.ts';
import { addItem, cleanCoins, COINS, COMMON_ITEMS, loadOf } from '../../shared/items.ts';
import { abilityMod, ABILITY_LABEL } from '../../shared/rules.ts';
import { CLASS_BY_ID, classLevels, defaultSlots } from '../../shared/classes.ts';
import { autoFeatures } from '../../shared/features.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { Modal } from './ui.tsx';

const ABILITY_IDS: Ability[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const fmtKg = (n: number) => n.toLocaleString('es', { maximumFractionDigits: 2 });
let seq = 0;
const newId = () => `i${Date.now().toString(36)}${(seq++).toString(36)}`;

/** Formulario corto para añadir un objeto, con sugerencias de objetos comunes. */
function AddItem({ onAdd }: { onAdd: (i: Item) => void }) {
  const [name, setName] = useState('');
  const [qty, setQty] = useState(1);
  const [weight, setWeight] = useState('');
  const known = COMMON_ITEMS.find(([n]) => n.toLowerCase() === name.trim().toLowerCase());
  return (
    <form
      className="inv-add"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        onAdd({ id: newId(), name: name.trim(), qty: Math.max(1, qty), weight: Number(weight.replace(',', '.')) || known?.[1] || 0 });
        setName('');
        setQty(1);
        setWeight('');
      }}
    >
      <input list="common-items" value={name} onChange={(e) => setName(e.target.value)} placeholder="Añadir objeto…" aria-label="Nombre del objeto" maxLength={80} />
      <datalist id="common-items">
        {COMMON_ITEMS.map(([n]) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <input className="num" type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value) || 1)} aria-label="Cantidad" title="Cantidad" />
      <input className="num" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder={known ? fmtKg(known[1]) : 'kg'} aria-label="Peso de cada uno en kilos" title="Peso de cada uno (kg)" />
      <button className="btn small" disabled={!name.trim()}>
        Añadir
      </button>
    </form>
  );
}

function CoinRow({ coins, onChange, readOnly }: { coins: Coins; onChange: (c: Coins) => void; readOnly?: boolean }) {
  return (
    <div className="coins">
      {COINS.map(({ id, short, name }) => (
        <label key={id} title={name}>
          <input className="num" type="number" min={0} value={coins[id]} readOnly={readOnly} onChange={(e) => onChange({ ...coins, [id]: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} />
          {short}
        </label>
      ))}
    </div>
  );
}

export function Inventory({ c, state, set, editable, dispatch }: { c: Character; state: CampaignView; set: (p: Partial<Character>) => void; editable: boolean; dispatch: Dispatch }) {
  const items = c.items ?? [];
  const coins = cleanCoins(c.coins);
  const load = loadOf({ ...c, coins });
  const others = state.characters.filter((x) => x.id !== c.id);
  const ratio = load.max ? load.kg / load.max : 0;
  return (
    <div className="inventory">
      <CoinRow coins={coins} onChange={(v) => set({ coins: v })} readOnly={!editable} />
      <ul className="inv-list">
        {items.map((it) => (
          <li key={it.id}>
            {editable ? (
              <input className="num" type="number" min={1} value={it.qty} aria-label={`Cantidad de ${it.name}`} onChange={(e) => set({ items: items.map((x) => (x.id === it.id ? { ...x, qty: Math.max(1, Number(e.target.value) || 1) } : x)) })} />
            ) : (
              <b>{it.qty}×</b>
            )}
            <span className="inv-name" title={it.note}>
              {it.name}
            </span>
            <small className="muted">{fmtKg(it.qty * it.weight)} kg</small>
            {editable && others.length > 0 && (
              <select value="" aria-label={`Dar ${it.name} a otro personaje`} title="Dárselo a otro personaje" onChange={(e) => e.target.value && dispatch({ type: 'item/give', from: c.id, id: it.id, to: e.target.value, qty: 1 })}>
                <option value="">Dar…</option>
                {others.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            )}
            {editable && (
              <button className="btn tiny ghost" aria-label={`Quitar ${it.name}`} onClick={() => set({ items: items.filter((x) => x.id !== it.id) })}>
                ✕
              </button>
            )}
          </li>
        ))}
        {!items.length && <li className="muted small">Sin objetos todavía.</li>}
      </ul>
      {editable && <AddItem onAdd={(i) => set({ items: addItem(items, i) })} />}
      <div className={`load ${ratio > 1 ? 'over' : ratio > 0.66 ? 'heavy' : ''}`} title="Puede cargar 7,5 kg por punto de Fuerza">
        <div style={{ width: `${Math.min(100, ratio * 100)}%` }} />
        <span>
          Carga {fmtKg(load.kg)} de {fmtKg(load.max)} kg{ratio > 1 ? ': sobrecargado' : ''}
        </span>
      </div>
    </div>
  );
}

/** Pestaña «Botín»: lo que encontró el grupo. El DM lo prepara y decide cuándo lo ven los jugadores. */
export function LootPanel({ state, dispatch }: { state: CampaignView; dispatch: Dispatch }) {
  const isGm = state.me.isGm;
  const loot = state.loot ?? { items: [], coins: cleanCoins(undefined), shown: false };
  const mine = isGm ? state.characters : state.characters.filter((c) => c.player.toLowerCase() === state.me.name.toLowerCase());
  const [who, setWho] = useState<string>(mine[0]?.id ?? '');
  const party = state.characters.filter((c) => c.player);
  const [split, setSplit] = useState<string[]>(() => party.map((c) => c.id));
  if (!isGm && !state.loot?.shown) return <p className="muted">El DM todavía no mostró ningún botín.</p>;
  const total = COINS.reduce((n, { id }) => n + loot.coins[id], 0);
  return (
    <div className="loot">
      {isGm && (
        <label className="check">
          <input type="checkbox" checked={loot.shown} onChange={(e) => dispatch({ type: 'loot/update', shown: e.target.checked })} /> Los jugadores lo ven y pueden tomar cosas
        </label>
      )}
      <h4>Monedas</h4>
      <CoinRow coins={loot.coins} readOnly={!isGm} onChange={(coins) => dispatch({ type: 'loot/update', coins })} />
      {isGm && total > 0 && (
        <div className="loot-split">
          <span className="small">Repartir entre:</span>
          {(party.length ? party : state.characters).map((c) => (
            <label key={c.id} className="check">
              <input type="checkbox" checked={split.includes(c.id)} onChange={(e) => setSplit((s) => (e.target.checked ? [...s, c.id] : s.filter((x) => x !== c.id)))} /> {c.name}
            </label>
          ))}
          <button className="btn small" disabled={!split.length} onClick={() => dispatch({ type: 'loot/split', characterIds: split })}>
            Repartir a partes iguales
          </button>
        </div>
      )}
      <h4>Objetos</h4>
      {mine.length > 0 && loot.items.length > 0 && (
        <label className="inline small">
          Para
          <select value={who} onChange={(e) => setWho(e.target.value)}>
            {mine.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <ul className="inv-list">
        {loot.items.map((it) => (
          <li key={it.id}>
            <b>{it.qty}×</b>
            <span className="inv-name" title={it.note}>
              {it.name}
            </span>
            <small className="muted">{fmtKg(it.weight)} kg c/u</small>
            {who && (
              <button className="btn tiny" onClick={() => dispatch({ type: 'loot/take', id: it.id, characterId: who, qty: 1 })}>
                Tomar{it.qty > 1 ? ' 1' : ''}
              </button>
            )}
            {isGm && (
              <button className="btn tiny ghost" aria-label={`Quitar ${it.name}`} onClick={() => dispatch({ type: 'loot/remove', id: it.id })}>
                ✕
              </button>
            )}
          </li>
        ))}
        {!loot.items.length && <li className="muted small">No hay objetos.</li>}
      </ul>
      {isGm && <AddItem onAdd={(item) => dispatch({ type: 'loot/add', item })} />}
    </div>
  );
}

const ASI: Record<string, number[]> = { guerrero: [4, 6, 8, 12, 14, 16, 19], picaro: [4, 8, 10, 12, 16, 19] };

/** Subir de nivel paso a paso: clase, PG, mejora de característica, rasgos y espacios nuevos. */
export function LevelUp({ c, onApply, onClose }: { c: Character; onApply: (p: Partial<Character>) => void; onClose: () => void }) {
  const parts = classLevels(c);
  const [cls, setCls] = useState(parts[0]?.name ?? '');
  const info = CLASS_BY_ID.get(cls);
  const die = info?.hitDie ?? 8;
  const con = abilityMod(c.abilities.con);
  const [rolled, setRolled] = useState<number | null>(null);
  const [useRoll, setUseRoll] = useState(false);
  const [boost, setBoost] = useState<[Ability | '', Ability | '']>(['', '']);
  const [feat, setFeat] = useState('');
  if (c.level >= 20) {
    return (
      <Modal title={`Subir de nivel a ${c.name}`} onClose={onClose}>
        <p>Ya está en el nivel 20.</p>
      </Modal>
    );
  }
  // Nueva línea de clase: «Pícaro 7 / Hechicero 1» → sube el número de la clase elegida
  const newClassName =
    parts.length > 1
      ? c.className
          .split('/')
          .map((p) => (CLASS_BY_ID.get(cls) && p.toLowerCase().includes(CLASS_BY_ID.get(cls)!.name.toLowerCase().slice(0, 4)) ? p.replace(/\d+/, (n) => String(Number(n) + 1)) : p))
          .join('/')
      : c.className.replace(/\d+/, (n) => String(Number(n) + 1));
  const next = { ...c, level: c.level + 1, className: newClassName };
  const clsLevel = (classLevels(next).find((x) => x.name === cls)?.level ?? next.level);
  const avg = Math.floor(die / 2) + 1;
  const gain = Math.max(1, (useRoll && rolled !== null ? rolled : avg) + con);
  const asi = (ASI[cls] ?? [4, 8, 12, 16, 19]).includes(clsLevel);
  const before = new Set(autoFeatures(c).map((f) => f.name));
  const fresh = autoFeatures(next).filter((f) => !before.has(f.name));
  const slotsNow = c.slots ?? [];
  const slotsNext = info?.caster || slotsNow.some(Boolean) ? defaultSlots(next) : null;
  const slotText = (s: number[]) => s.map((n, i) => (n ? `nv${i + 1}: ${n}` : '')).filter(Boolean).join(' · ') || 'ninguno';

  const apply = () => {
    const abilities = { ...c.abilities };
    for (const a of boost) if (a) abilities[a] = Math.min(20, abilities[a] + 1);
    // Si la constitución sube, también da un PG más por cada nivel
    const conGain = abilityMod(abilities.con) - con;
    const hpGain = gain + conGain * next.level;
    const features = c.features ? [...c.features, ...fresh.filter((f) => !c.features!.some((x) => x.name === f.name)), ...(feat.trim() ? [{ name: feat.trim(), source: 'Dote' }] : [])] : feat.trim() ? [...autoFeatures(next), { name: feat.trim(), source: 'Dote' }] : undefined;
    onApply({
      level: next.level,
      className: newClassName,
      maxHp: c.maxHp + hpGain,
      hp: c.hp + hpGain,
      abilities,
      ...(features ? { features } : {}),
      ...(slotsNext ? { slots: slotsNext } : {}),
    });
    onClose();
  };

  return (
    <Modal title={`${c.name} sube al nivel ${next.level}`} onClose={onClose}>
      <div className="levelup">
        {parts.length > 1 && (
          <label className="inline">
            Clase que sube
            <select value={cls} onChange={(e) => setCls(e.target.value)}>
              {parts.map((p) => (
                <option key={p.name} value={p.name}>
                  {CLASS_BY_ID.get(p.name)?.name} {p.level} → {p.level + 1}
                </option>
              ))}
            </select>
          </label>
        )}
        <section>
          <h4>Puntos de golpe</h4>
          <div className="row gap wrap">
            <label className="check">
              <input type="radio" checked={!useRoll} onChange={() => setUseRoll(false)} /> Promedio: {avg} {con ? `${con > 0 ? '+' : '−'} ${Math.abs(con)} (Con)` : ''}
            </label>
            <label className="check">
              <input type="radio" checked={useRoll} onChange={() => setUseRoll(true)} /> Tirar 1d{die}
            </label>
            {useRoll && (
              <button className="btn small" onClick={() => setRolled(1 + Math.floor(Math.random() * die))}>
                {rolled === null ? 'Tirar' : `Salió ${rolled} · otra vez`}
              </button>
            )}
          </div>
          <p className="small">
            PG máximos: {c.maxHp} → <b>{c.maxHp + gain}</b>
          </p>
        </section>
        {asi && (
          <section>
            <h4>Mejora de característica</h4>
            <p className="muted small">Dos +1 (pueden ir a la misma) o una dote en su lugar.</p>
            <div className="row gap wrap">
              {[0, 1].map((i) => (
                <select key={i} value={boost[i]} disabled={!!feat.trim()} onChange={(e) => setBoost((b) => (i ? [b[0], e.target.value as Ability] : [e.target.value as Ability, b[1]]))} aria-label={`Mejora ${i + 1}`}>
                  <option value="">+1 a…</option>
                  {ABILITY_IDS.map((a) => (
                    <option key={a} value={a}>
                      {ABILITY_LABEL[a]} ({c.abilities[a]})
                    </option>
                  ))}
                </select>
              ))}
              <input value={feat} onChange={(e) => setFeat(e.target.value)} placeholder="o una dote: Centinela…" maxLength={60} aria-label="Dote" />
            </div>
          </section>
        )}
        <section>
          <h4>Rasgos nuevos</h4>
          {fresh.length ? (
            <ul className="small">
              {fresh.map((f) => (
                <li key={f.name}>
                  {f.name} <span className="muted">({f.source})</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">Ninguno que conozca la mesa en este nivel: revisa el manual por si la subclase da algo.</p>
          )}
        </section>
        {slotsNext && (
          <section>
            <h4>Espacios de conjuro</h4>
            <p className="small">
              {slotText(slotsNow)} → <b>{slotText(slotsNext)}</b>
            </p>
            <p className="muted small">Si aprende conjuros nuevos, añádelos desde el libro de conjuros.</p>
          </section>
        )}
        <div className="row gap">
          <span className="spacer" />
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn primary" disabled={useRoll && rolled === null} onClick={apply}>
            Subir a nivel {next.level}
          </button>
        </div>
      </div>
    </Modal>
  );
}
