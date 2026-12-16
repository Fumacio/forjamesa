import { API_URL } from '../lib/api';
import { useEffect, useRef, useState } from 'react';
import type { Ability, CampaignView, Character, CharSpell, Nivel20Preview } from '../../shared/types.ts';
import { ABILITIES } from '../../shared/types.ts';
import { ABILITY_LABEL, abilityMod, TOKEN_COLORS } from '../../shared/rules.ts';
import { norm, preparedLimit } from '../../shared/classes.ts';
import { featuresOf, resourcesOf } from '../../shared/features.ts';
import { formatMod } from '../../shared/dice.ts';
import { header, readPasted, sheetPart, type SheetPart } from '../../shared/nivel20.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { FeatureEditor, SkillEditor, SlotEditor } from './SheetSections.tsx';
import SpellBook, { knownSpells } from './SpellBook.tsx';
import { Modal, NumberField } from './ui.tsx';

const PARTS: [SheetPart, string, string][] = [
  ['info', 'Información', 'es la primera pestaña de la ficha'],
  ['magic', 'Conjuros', 'opcional: en esa pestaña elige «Mi lista», pulsa «Ver más» hasta el final y copia igual'],
  ['feats', 'Rasgos', 'opcional: si no la pegas, se ponen los de su clase y raza'],
];

const STEPS = ['Ficha', 'Datos', 'Vida y combate', 'Conjuros', 'Rasgos', 'Confirmar'];

async function post<T>(campaignId: string, body: object): Promise<T> {
  const res = await fetch(`${API_URL}/api/campaigns/${campaignId}/nivel20`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? 'No se pudo leer la ficha');
  return data as T;
}

/** Trae un personaje de Nivel20 y deja revisar cada parte antes de guardarlo. */
export default function ImportWizard({ state, dispatch, campaignId, onClose }: { state: CampaignView; dispatch: Dispatch; campaignId: string; onClose: (updated?: string, createdAmong?: Set<string>) => void }) {
  const { isGm, name: me } = state.me;
  const [step, setStep] = useState(0);
  const [typed, setTyped] = useState('');
  const [parts, setParts] = useState<string[]>([]); // pestañas de la ficha pegadas
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [portrait, setPortrait] = useState('');
  const [usePortrait, setUsePortrait] = useState(true);
  const [keepExtra, setKeepExtra] = useState(true);
  const [c, setC] = useState<Character | null>(null);
  const [target, setTarget] = useState(''); // id del personaje que se actualiza; '' = nuevo
  const set = (patch: Partial<Character>) => setC((x) => x && { ...x, ...patch });

  const mine = state.characters.filter((x) => isGm || x.player.toLowerCase() === me.toLowerCase());
  const old = mine.find((x) => x.id === target);
  // Lo que se agregó a mano en la mesa y Nivel20 no trae
  const extraSpells = (old?.spells ?? []).filter((s) => !c?.spells?.some((x) => x.id === s.id));
  const extraAttacks = (old?.attacks ?? []).filter((a) => !c?.attacks.some((x) => norm(x.name) === norm(a.name)));
  // El texto pegado no dice cuáles están sin preparar: se respeta lo marcado en la mesa
  const withOldState = (s: CharSpell): CharSpell => {
    const was = parts.length && s.prepared === undefined ? old?.spells?.find((x) => x.id === s.id) : undefined;
    return was ? { ...s, prepared: was.prepared, always: s.always ?? was.always } : s;
  };
  const extras = [...extraAttacks.map((a) => a.name), ...knownSpells({ spells: extraSpells }).map((k) => k.spell.name)];

  const load = (p: Nivel20Preview) => {
    const same = mine.find((x) => (p.character.sourceUrl && x.sourceUrl === p.character.sourceUrl) || norm(x.name) === norm(p.character.name));
    setC({ ...p.character, id: '', player: isGm ? '' : me, color: TOKEN_COLORS[state.characters.length % TOKEN_COLORS.length], imageUrl: '', notes: '', tempHp: 0, updatedAt: 0 });
    setTarget(same?.id ?? '');
    setPortrait(p.portrait);
    setUsePortrait(!!p.portrait && !same?.imageUrl);
    setWarnings(p.warnings);
  };

  /** Lo que se pegó: una pestaña de la ficha, su enlace o el código de la página. */
  const take = (text: string) => {
    const t = text.trim();
    if (!t || busy) return;
    setTyped('');
    setError('');
    if (/^\S+$/.test(t) && /nivel20\.com|^https?:/i.test(t)) return void read({ url: t });
    if (/category=abilities/.test(t)) return void read({ html: t });
    if (!sheetPart(text)) return setError('Eso no es una ficha de Nivel20. Ábrela en la pestaña Información, haz clic en una zona vacía y pulsa Ctrl+A y Ctrl+C.');
    const who = header(text)?.name;
    const next = [...parts.filter((p) => header(p)?.name === who), text];
    setParts(next);
    const p = readPasted(next);
    if (p) load(p);
    else setC(null);
  };
  const takeRef = useRef(take);
  takeRef.current = take;
  useEffect(() => {
    if (step !== 0) return;
    // Se puede pegar sin hacer clic antes en el cuadro
    const onPaste = (e: ClipboardEvent) => {
      const text = e.clipboardData?.getData('text/plain') ?? '';
      if (!text.trim()) return;
      e.preventDefault();
      takeRef.current(text);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [step]);

  const read = async (body: object) => {
    setBusy('Leyendo la ficha y sus conjuros…');
    setError('');
    try {
      const p = await post<Nivel20Preview>(campaignId, body);
      load(p);
      setParts([]);
      setStep(1);
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy('');
  };

  const save = async () => {
    if (!c) return;
    setBusy('Guardando…');
    setError('');
    try {
      const imageUrl = usePortrait && portrait ? (await post<{ url: string }>(campaignId, { portrait })).url : (old?.imageUrl ?? '');
      const before = new Set(state.characters.map((x) => x.id));
      const next: Character = old
        ? {
            ...c,
            // Lo que no vino en lo pegado sigue como estaba
            subclass: c.subclass ?? old.subclass, features: c.features ?? old.features, preparedMax: c.preparedMax ?? old.preparedMax, sourceUrl: c.sourceUrl ?? old.sourceUrl,
            ...(keepExtra ? { attacks: [...c.attacks, ...extraAttacks], spells: [...(c.spells ?? []).map(withOldState), ...extraSpells] } : {}),
            id: old.id, player: old.player, color: old.color, notes: old.notes, tempHp: old.tempHp, hp: Math.min(old.hp, c.maxHp), imageUrl, mini: old.mini,
          }
        : { ...c, imageUrl };
      if (await dispatch({ type: 'character/upsert', character: next })) return onClose(old?.id, old ? undefined : before);
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy('');
  };

  const known = c ? knownSpells(c) : [];
  const feats = c ? featuresOf(c) : [];
  const resources = c ? resourcesOf(c) : [];
  /** Lo que ya tiene en la mesa, si es distinto. */
  const keep = (key: 'ac' | 'maxHp' | 'speed', label: string) =>
    old && c && old[key] !== c[key] ? (
      <button className="link" onClick={() => set({ [key]: old[key], ...(key === 'maxHp' ? { hp: old.hp } : {}) })}>
        En la mesa: {old[key]}. Conservar {label}
      </button>
    ) : null;

  return (
    <Modal title="Importar de Nivel20" onClose={() => !busy && onClose()} wide>
      <ol className="wiz-steps">
        {STEPS.map((s, i) => (
          <li key={s} className={i === step ? 'on' : i < step ? 'done' : ''} aria-current={i === step ? 'step' : undefined}>
            <button disabled={!c || !!busy} onClick={() => setStep(i)}>
              {s}
            </button>
          </li>
        ))}
      </ol>

      <div className="wiz-body">
        {step === 0 && (
          <>
            <ol className="wiz-how">
              <li>
                Abre tu ficha en Nivel20 y pulsa <kbd>Ctrl</kbd> + <kbd>A</kbd> y <kbd>Ctrl</kbd> + <kbd>C</kbd>.
              </li>
              <li>
                Vuelve aquí y pulsa <kbd>Ctrl</kbd> + <kbd>V</kbd>.
              </li>
            </ol>
            <textarea
              className={`wiz-paste${parts.length ? ' small' : ''}`}
              autoFocus
              value={typed}
              disabled={!!busy}
              aria-label="Pegar la ficha"
              placeholder={parts.length ? 'Pega aquí otra pestaña' : 'Pega aquí la ficha'}
              onChange={(e) => setTyped(e.target.value)}
            />
            {typed.trim() && (
              <button className="btn primary" disabled={!!busy} onClick={() => take(typed)}>
                Leer
              </button>
            )}
            {parts.length > 0 && (
              <div className="wiz-read" role="status">
                <strong>{c ? `${c.name}: ${c.race}, ${c.className} ${c.level}` : 'Falta la pestaña Información'}</strong>
                <ul>
                  {PARTS.map(([id, label, hint]) => {
                    const done = parts.some((p) => sheetPart(p) === id);
                    return (
                      <li key={id} className={done ? 'done' : ''}>
                        {done ? '✓' : '○'} {label}
                        {!done && <span className="muted"> {hint}</span>}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            <details>
              <summary>Otras formas</summary>
              <p className="small">
                También puedes pegar arriba el enlace de una ficha pública. Trae todo de una vez, pero a veces Nivel20 lo bloquea. Si la guardaste con Ctrl + S, elige el archivo:
              </p>
              <input
                type="file"
                accept=".html,.htm,text/html"
                disabled={!!busy}
                aria-label="Archivo HTML de la ficha"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) read({ html: await f.text() });
                }}
              />
            </details>
          </>
        )}

        {c && step > 0 && warnings.length > 0 && (
          <ul className="wiz-warn">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}

        {c && step === 1 && (
          <>
            <div className="form-grid">
              <label>
                Nombre
                <input value={c.name} onChange={(e) => set({ name: e.target.value })} />
              </label>
              <label>
                Raza
                <input value={c.race} onChange={(e) => set({ race: e.target.value })} />
              </label>
              <label>
                Clase
                <input value={c.className} onChange={(e) => set({ className: e.target.value })} />
              </label>
              <label>
                Subclase
                <input value={c.subclass ?? ''} onChange={(e) => set({ subclass: e.target.value })} />
              </label>
              <label>
                Nivel
                <NumberField value={c.level} min={1} max={20} onChange={(n) => set({ level: Math.max(1, Math.min(20, n)) })} />
              </label>
            </div>
            <div className="wiz-abilities">
              {ABILITIES.map((a: Ability) => (
                <label key={a}>
                  {ABILITY_LABEL[a]}
                  <NumberField value={c.abilities[a]} min={1} max={30} onChange={(n) => set({ abilities: { ...c.abilities, [a]: n } })} />
                  <small>
                    {formatMod(abilityMod(c.abilities[a]))}
                    {c.saveProficiencies.includes(a) && ' · salv.'}
                  </small>
                </label>
              ))}
            </div>
            <h4>Habilidades</h4>
            <SkillEditor c={c} set={set} editable />
          </>
        )}

        {c && step === 2 && (
          <>
            <div className="wiz-big">
              <label>
                Puntos de golpe
                <NumberField value={c.maxHp} min={1} onChange={(n) => set({ maxHp: Math.max(1, n), hp: Math.max(1, n) })} />
                {keep('maxHp', 'esos PG')}
              </label>
              <label>
                Clase de armadura
                <NumberField value={c.ac} onChange={(n) => set({ ac: n })} />
                {keep('ac', 'esa CA')}
              </label>
              <label>
                Velocidad (pies)
                <NumberField value={c.speed} min={0} onChange={(n) => set({ speed: n })} />
                {keep('speed', 'esa velocidad')}
              </label>
            </div>
            <h4>Ataques</h4>
            {!c.attacks.length && <p className="muted small">La ficha no trae ataques. Se pueden añadir después.</p>}
            <table className="attacks">
              <tbody>
                {c.attacks.map((a, i) => {
                  const upd = (patch: Partial<typeof a>) => set({ attacks: c.attacks.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                  return (
                    <tr key={a.id}>
                      <td>
                        <input value={a.name} aria-label="Nombre del ataque" onChange={(e) => upd({ name: e.target.value })} />
                      </td>
                      <td className="narrow">
                        <NumberField value={a.toHit} title="Bonificador de ataque" onChange={(n) => upd({ toHit: n })} />
                      </td>
                      <td>
                        <input value={a.damage} aria-label="Daño" onChange={(e) => upd({ damage: e.target.value })} />
                      </td>
                      <td>
                        <input value={a.damageType} aria-label="Tipo de daño" onChange={(e) => upd({ damageType: e.target.value })} />
                      </td>
                      <td className="actions">
                        <button className="btn tiny ghost" aria-label={`Quitar ${a.name}`} onClick={() => set({ attacks: c.attacks.filter((_, j) => j !== i) })}>
                          ✕
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        )}

        {c && step === 3 && (
          <>
            {(known.length > 0 || (c.slots ?? []).some(Boolean)) && <SlotEditor c={c} set={set} editable />}
            <SpellBook character={c} editable onChange={(spells) => set({ spells })} />
          </>
        )}

        {c && step === 4 && (
          <>
            {resources.length > 0 && (
              <p>
                Recursos: {resources.map((r) => `${r.name} ${r.total}`).join(' · ')}
              </p>
            )}
            <FeatureEditor c={c} set={set} editable />
          </>
        )}

        {c && step === 5 && (
          <>
            <label>
              Guardar como
              <select value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="">Personaje nuevo</option>
                {mine.map((x) => (
                  <option key={x.id} value={x.id}>
                    Actualizar a {x.name}
                  </option>
                ))}
              </select>
            </label>
            {old && <p className="muted small">Se reemplazan sus datos, ataques, conjuros y rasgos. Conserva sus PG actuales ({Math.min(old.hp, c.maxHp)}), notas, color y lo que lleva gastado.</p>}
            {extras.length > 0 && (
              <label className="check">
                <input type="checkbox" checked={keepExtra} onChange={(e) => setKeepExtra(e.target.checked)} />
                <span>Conservar lo que ya tenía y no vino en la ficha: {extras.join(', ')}</span>
              </label>
            )}
            {isGm && !old && (
              <label>
                Jugador que lo controla
                <input value={c.player} onChange={(e) => set({ player: e.target.value })} placeholder="(vacío = PNJ del DM)" />
              </label>
            )}
            {portrait && (
              <label className="check">
                <input type="checkbox" checked={usePortrait} onChange={(e) => setUsePortrait(e.target.checked)} /> Usar el retrato de Nivel20
              </label>
            )}
            <dl className="wiz-summary">
              <dt>{c.name}</dt>
              <dd>
                {c.race} · {c.className} {c.level}
                {c.subclass ? ` · ${c.subclass}` : ''}
              </dd>
              <dt>Combate</dt>
              <dd>
                {c.maxHp} PG · CA {c.ac}
                {old && old.ac !== c.ac ? ` (en la mesa tiene ${old.ac})` : ''} · {c.speed} pies · {c.attacks.length} ataques
              </dd>
              <dt>Conjuros</dt>
              <dd>{known.length ? `${known.filter((k) => k.ready).length} listos y ${known.filter((k) => !k.ready).length} sin preparar${preparedLimit(c) ? ` · prepara ${preparedLimit(c)}` : ''}` : 'Ninguno'}</dd>
              <dt>Rasgos</dt>
              <dd>{feats.length}</dd>
            </dl>
          </>
        )}
      </div>

      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
      <div className="wiz-foot">
        {busy && <span className="muted">{busy}</span>}
        <span className="spacer" />
        {step > 0 && (
          <button className="btn" disabled={!!busy} onClick={() => setStep(step - 1)}>
            Atrás
          </button>
        )}
        {c && step < 5 && (
          <button className="btn primary" disabled={!!busy} onClick={() => setStep(step + 1)}>
            Siguiente
          </button>
        )}
        {c && step === 5 && (
          <button className="btn primary" disabled={!!busy || !c.name.trim()} onClick={save}>
            {old ? `Actualizar a ${old.name}` : 'Crear personaje'}
          </button>
        )}
      </div>
    </Modal>
  );
}
