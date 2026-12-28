import { API_URL } from '../lib/api';
import { useEffect, useRef, useState } from 'react';
import type { Ability, CampaignView, Character, CharSpell, Nivel20Preview } from '../../shared/types.ts';
import { ABILITIES } from '../../shared/types.ts';
import { ABILITY_LABEL, abilityMod, TOKEN_COLORS } from '../../shared/rules.ts';
import { norm, preparedLimit } from '../../shared/classes.ts';
import { featuresOf, resourcesOf } from '../../shared/features.ts';
import { formatMod } from '../../shared/dice.ts';
import { header, readPasted, sheetLink, sheetPart, sheetPortrait, type SheetPart } from '../../shared/nivel20.ts';
import { COPY_BOOKMARK, isPage, readPage } from '../../shared/nivel20Page.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { FeatureEditor, SkillEditor, SlotEditor } from './SheetSections.tsx';
import SpellBook, { knownSpells } from './SpellBook.tsx';
import { Modal, NumberField } from './ui.tsx';
import { notify } from '../lib/dialogs.tsx';

const PARTS: [SheetPart, string, string][] = [
  ['info', 'Información', 'es la primera pestaña de la ficha'],
  ['magic', 'Conjuros', 'opcional: en esa pestaña elige «Mi lista», pulsa «Ver más» hasta el final y cópiala igual'],
  ['feats', 'Rasgos', 'opcional: si no la pegas, se ponen los de su clase y raza'],
];

const STEPS = ['Resumen', 'Datos', 'Vida y combate', 'Conjuros', 'Rasgos'];

/** Lo copiado: el texto y, si el navegador lo da, su versión con enlaces e imágenes. */
export interface Paste {
  text: string;
  html: string;
}
export const pasteOf = (e: ClipboardEvent): Paste => ({ text: e.clipboardData?.getData('text/plain') ?? '', html: e.clipboardData?.getData('text/html') ?? '' });
export const isSheet = (p: Paste) => isPage(p.text) || !!sheetPart(p.text);

async function fromClipboard(): Promise<Paste> {
  try {
    const [item] = await navigator.clipboard.read();
    const get = async (type: string) => (item.types.includes(type) ? (await item.getType(type)).text() : '');
    return { text: await get('text/plain'), html: await get('text/html') };
  } catch {
    return { text: await navigator.clipboard.readText(), html: '' };
  }
}

/** Trae un personaje de Nivel20 copiado y pegado. Se puede crear al momento o revisar antes cada parte. */
export default function ImportWizard({ state, dispatch, campaignId, initial, onClose }: { state: CampaignView; dispatch: Dispatch; campaignId: string; initial?: Paste | null; onClose: (updated?: string, createdAmong?: Set<string>) => void }) {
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

  /** Lo que se pegó: la página entera (con el favorito) o una pestaña de la ficha. */
  const take = ({ text, html }: Paste) => {
    if (!text.trim() || busy) return;
    setTyped('');
    setError('');
    if (isPage(text)) {
      const p = readPage(text);
      if (!p) return setError('No se pudo leer esa página. Recarga la ficha en Nivel20 y cópiala otra vez.');
      setParts([]);
      setStep(0);
      return load(p);
    }
    if (/^\s*(https?:\/\/)?\S*nivel20\.com\S*\s*$/i.test(text)) return setError('Eso es solo el enlace. Abre la ficha y copia su contenido con Ctrl + A y Ctrl + C.');
    const part = sheetPart(text);
    if (!part) return setError('Eso no es una ficha de Nivel20. Ábrela en la pestaña Información, haz clic en una zona vacía y pulsa Ctrl + A y Ctrl + C.');
    const who = header(text)?.name;
    const next = [...parts.filter((p) => header(p)?.name === who), text];
    setParts(next);
    const p = readPasted(next);
    if (!p) return setC(null);
    // Otra pestaña del mismo personaje: se suma sin perder lo que ya se corrigió
    if (c && part !== 'info' && norm(header(next[0])?.name ?? '') === norm(who ?? '')) {
      const { spells, slots, preparedMax, features, subclass } = p.character;
      return set(part === 'magic' ? { spells, slots, preparedMax } : { features, subclass: subclass ?? c.subclass });
    }
    setStep(0);
    load({ ...p, portrait: sheetPortrait(html), character: { ...p.character, sourceUrl: sheetLink(html) } });
  };
  const takeRef = useRef(take);
  takeRef.current = take;
  useEffect(() => {
    if (initial) takeRef.current(initial);
    // Se puede pegar en cualquier momento, sin hacer clic antes en ningún lado
    const onPaste = (e: ClipboardEvent) => {
      const p = pasteOf(e);
      const typing = (e.target as HTMLElement).matches?.('input, textarea') && !(e.target as HTMLElement).matches('.wiz-paste');
      if (!p.text.trim() || (typing && !isSheet(p))) return;
      e.preventDefault();
      takeRef.current(p);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pasteButton = (label: string) => (
    <button
      className="btn primary"
      disabled={!!busy}
      onClick={() => fromClipboard().then((p) => (p.text.trim() ? take(p) : setError('No hay nada copiado todavía.')), () => setError('El navegador no dejó leer lo copiado: pulsa Ctrl + V, o mantén el dedo en el cuadro y elige Pegar.'))}
    >
      {label}
    </button>
  );
  const pasteBox = (
    <textarea
      className="wiz-paste"
      value={typed}
      disabled={!!busy}
      aria-label="Pegar la ficha"
      placeholder="o pega aquí con Ctrl + V"
      onChange={(e) => {
        const text = e.target.value;
        // En el celular, pegar llega como texto escrito
        if (text.length > typed.length + 40) take({ text, html: '' });
        else setTyped(text);
      }}
    />
  );

  const save = async () => {
    if (!c) return;
    setBusy('Guardando…');
    setError('');
    try {
      let imageUrl = old?.imageUrl ?? '';
      if (usePortrait && portrait) {
        // Sin retrato el personaje se crea igual
        const res = await fetch(`${API_URL}/api/campaigns/${campaignId}/nivel20/portrait`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: portrait }) }).catch(() => null);
        imageUrl = res?.ok ? ((await res.json()) as { url: string }).url : imageUrl;
        if (!res?.ok) notify('No se pudo traer el retrato. El personaje se guarda igual: puedes subir la imagen desde su ficha.');
      }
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
      {c && (
        <div className="wiz-tabs" role="tablist">
          {STEPS.map((t, i) => (
            <button key={t} role="tab" aria-selected={i === step} className={i === step ? 'on' : ''} disabled={!!busy} onClick={() => setStep(i)}>
              {t}
            </button>
          ))}
        </div>
      )}

      <div className="wiz-body">
        {!c && (
          <>
            <ol className="wiz-how">
              <li>
                Abre tu ficha en Nivel20 y copia todo: <kbd>Ctrl</kbd> + <kbd>A</kbd> y <kbd>Ctrl</kbd> + <kbd>C</kbd>. En el celular, mantén el dedo sobre un texto, «Seleccionar todo» y «Copiar».
              </li>
              <li>Vuelve aquí y pégala:</li>
            </ol>
            <div className="wiz-drop">
              {pasteButton('Pegar')}
              {pasteBox}
            </div>
            {parts.length > 0 && (
              <p role="status">
                Leí {parts.map((p) => PARTS.find(([id]) => id === sheetPart(p))![1]).join(' y ')}. Falta la pestaña <strong>Información</strong>: cópiala y pégala igual.
              </p>
            )}
            <div className="wiz-fav">
              <h4>Con todas las pestañas en un clic</h4>
              <p>
                Arrastra este botón a la barra de favoritos del navegador:{' '}
                <a className="btn small" ref={(el) => el?.setAttribute('href', COPY_BOOKMARK)} onClick={(e) => (e.preventDefault(), notify('Arrástralo a la barra de favoritos. Si no la ves, pulsa Ctrl + Mayús + B.'))}>
                  Copiar ficha
                </a>
              </p>
              <p className="muted small">Después, con tu ficha abierta en Nivel20, toca ese favorito y pega aquí. Copia también conjuros, rasgos y retrato, y no envía nada a ningún sitio.</p>
            </div>
          </>
        )}

        {c && step === 0 && (
          <>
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
            {warnings.length > 0 && (
              <ul className="wiz-warn">
                {warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            )}
            {parts.length > 0 && parts.length < PARTS.length && (
              <div className="wiz-read">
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
                {pasteButton('Pegar otra pestaña')}
              </div>
            )}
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
          </>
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

      </div>

      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
      {c && (
        <div className="wiz-foot">
          <button className="btn ghost" disabled={!!busy} onClick={() => (setC(null), setParts([]), setStep(0))}>
            Pegar otra ficha
          </button>
          <span className="spacer" />
          {busy && <span className="muted">{busy}</span>}
          <button className="btn primary" disabled={!!busy || !c.name.trim()} onClick={save}>
            {old ? `Actualizar a ${old.name}` : 'Crear personaje'}
          </button>
        </div>
      )}
    </Modal>
  );
}
