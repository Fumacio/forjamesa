// Inventario y monedas de un personaje, y el botín del grupo.
import { useState } from 'react';
import type { CampaignView, Character, Coins, Item } from '../../shared/types.ts';
import { addItem, cleanCoins, COINS, COMMON_ITEMS, loadOf } from '../../shared/items.ts';
import type { Dispatch } from '../lib/useCampaign.ts';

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
