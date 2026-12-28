import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CampaignView, ChatMessage, Token } from '../../shared/types.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { Icon, Popover } from './ui.tsx';
import { canControl } from './TokenCard.tsx';
import { ask } from '../lib/dialogs.tsx';
import { setDiceSkin, setPrivateRoll, useDiceSkin, usePrivateRoll } from '../lib/rollPrefs.ts';
import { DICE_SKINS } from '../../shared/diceSkins.ts';

const DICE = [4, 6, 8, 10, 12, 20, 100];

interface Props {
  state: CampaignView;
  dispatch: Dispatch;
  target: Token | null;
  /** Con más lugar para el historial (si el panel lo permite). */
  big?: boolean;
  onBig?: (v: boolean) => void;
}

export default function ChatPanel({ state, dispatch, target, big = false, onBig }: Props) {
  const [text, setText] = useState('');
  const whisper = usePrivateRoll();
  const skin = useDiceSkin();
  const [pool, setPool] = useState<Record<number, number>>({});
  const [mod, setMod] = useState(0);
  const [adv, setAdv] = useState<'' | 'kh1' | 'kl1'>('');
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const canApply = !!target && (state.me.isGm || canControl(state, target));
  const apply = (amount: number) => target && dispatch({ type: "token/damage", id: target.id, amount });

  // Intro (fuera de cualquier campo) lleva al chat
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || (e.target as HTMLElement).matches("input, textarea, select, button")) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const isGm = state.me.isGm;

  // Baja solo si ya se estaba al final: leyendo tiradas viejas, avisa cuántas llegaron
  const [only, setOnly] = useState<'todo' | 'tiradas'>('todo');
  const atEnd = useRef(true);
  const lastSeen = useRef<string | undefined>(undefined);
  const [unread, setUnread] = useState(0);
  const lastId = state.chat[state.chat.length - 1]?.id;
  const toEnd = () => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    atEnd.current = true;
    lastSeen.current = lastId;
    setUnread(0);
  };
  const onScroll = () => {
    const el = listRef.current!;
    atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    if (atEnd.current) {
      lastSeen.current = lastId;
      if (unread) setUnread(0);
    }
  };
  useLayoutEffect(() => {
    const mine = state.chat[state.chat.length - 1]?.author === state.me.name;
    if (atEnd.current || mine) return toEnd();
    setUnread(state.chat.length - 1 - state.chat.findIndex((m) => m.id === lastSeen.current));
  }, [lastId]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(toEnd, [only]); // eslint-disable-line react-hooks/exhaustive-deps
  // Al cambiar el alto del panel, lo último sigue a la vista
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      if (atEnd.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const poolExpr = () => {
    const parts = Object.entries(pool)
      .filter(([, n]) => n > 0)
      .map(([s, n]) => {
        if (Number(s) === 20 && adv && n === 1) return `2d20${adv}`;
        return `${n}d${s}`;
      });
    if (!parts.length) return '';
    return parts.join('+') + (mod ? (mod > 0 ? `+${mod}` : `${mod}`) : '');
  };

  const rollPool = async () => {
    const expr = poolExpr();
    if (!expr) return;
    const label = adv === 'kh1' && pool[20] === 1 ? 'Con ventaja' : adv === 'kl1' && pool[20] === 1 ? 'Con desventaja' : undefined;
    if (await dispatch({ type: 'chat/roll', expression: expr, label, whisper })) {
      setPool({});
      setMod(0);
      setAdv('');
    }
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    if (await dispatch({ type: 'chat/send', text, whisper })) setText('');
  };

  const shown = only === 'tiradas' ? state.chat.filter((m) => m.roll) : state.chat;
  return (
    <section className="panel chat">
      <div className="panel-head">
        <div className="chat-filter" role="radiogroup" aria-label="Qué mostrar">
          {(['todo', 'tiradas'] as const).map((v) => (
            <button key={v} role="radio" aria-checked={only === v} className={only === v ? 'on' : ''} onClick={() => setOnly(v)}>
              {v === 'todo' ? 'Todo' : 'Tiradas'}
            </button>
          ))}
        </div>
        <span className="spacer" />
        <Popover label="Ajustes de los dados" button="⚙">
          <h4>Tus dados</h4>
          <div className="dice-skins" role="radiogroup" aria-label="Aspecto de tus dados">
            {DICE_SKINS.map((k) => (
              <button
                key={k.id}
                role="radio"
                aria-checked={skin === k.id}
                className={`skin-swatch ${skin === k.id ? 'on' : ''}`}
                style={{ ['--face' as string]: k.face, ['--ink' as string]: k.ink, ['--edge' as string]: k.edge }}
                onClick={() => setDiceSkin(k.id)}
                title={k.name}
                aria-label={k.name}
              >
                20
              </button>
            ))}
          </div>
          <p className="muted small">Los demás ven tus dados con este aspecto.</p>
          {isGm && state.chat.length > 0 && (
            <button className="btn small danger" onClick={async () => (await ask('¿Vaciar el chat para todos?', { confirm: 'Vaciar', danger: true })) && dispatch({ type: 'chat/clear' })}>
              Vaciar el chat
            </button>
          )}
        </Popover>
        {onBig && (
          <button className="btn small ghost chat-big-btn" aria-pressed={big} onClick={() => onBig(!big)} title={big ? 'Volver a mostrar la lista de iniciativa' : 'Dar más lugar al historial'}>
            {big ? 'Achicar' : 'Ampliar'}
          </button>
        )}
      </div>
      <div className="chat-wrap">
        <div className="chat-list" ref={listRef} onScroll={onScroll}>
          {shown.length === 0 && <p className="muted small empty">{only === 'tiradas' ? 'Todavía no hay tiradas.' : 'Escribe un mensaje o elige dados para tirar.'}</p>}
          {shown.map((m) => (
            <Message key={m.id} m={m} me={state.me.name} target={canApply ? target : null} onApply={apply} />
          ))}
        </div>
        {unread > 0 && (
          <button className="chat-new" onClick={toEnd}>
            {unread === 1 ? '1 mensaje nuevo' : `${unread} mensajes nuevos`} ↓
          </button>
        )}
      </div>

      <div className="dice-tray">
        {DICE.map((d) => (
          <button
            key={d}
            className={`die d${d} ${pool[d] ? 'on' : ''}`}
            onClick={() => setPool((p) => ({ ...p, [d]: (p[d] ?? 0) + 1 }))}
            onContextMenu={(e) => {
              e.preventDefault();
              setPool((p) => ({ ...p, [d]: Math.max(0, (p[d] ?? 0) - 1) }));
            }}
            title="Clic: añadir · clic derecho: quitar"
          >
            <Icon name={`d${d}`} size={22} />
            <span>d{d}</span>
            {pool[d] ? <b className="die-count">{pool[d]}</b> : null}
          </button>
        ))}
      </div>
      {poolExpr() && (
        <div className="pool-row">
          <code>{poolExpr()}</code>
          <button className="btn tiny" onClick={() => setMod(mod - 1)}>
            −
          </button>
          <button className="btn tiny" onClick={() => setMod(mod + 1)}>
            +
          </button>
          {pool[20] === 1 && (
            <>
              <button className={`btn tiny ${adv === 'kh1' ? 'primary' : ''}`} onClick={() => setAdv(adv === 'kh1' ? '' : 'kh1')} title="Ventaja">
                V
              </button>
              <button className={`btn tiny ${adv === 'kl1' ? 'primary' : ''}`} onClick={() => setAdv(adv === 'kl1' ? '' : 'kl1')} title="Desventaja">
                D
              </button>
            </>
          )}
          <span className="spacer" />
          <button className="btn tiny ghost" onClick={() => (setPool({}), setMod(0), setAdv(''))}>
            ✕
          </button>
          <button className="btn small primary" onClick={rollPool}>
            Tirar
          </button>
        </div>
      )}

      <form className="chat-input" onSubmit={send}>
        <button
          type="button"
          className={`btn small privacy ${whisper ? 'on' : ''}`}
          aria-pressed={whisper}
          onClick={() => setPrivateRoll(!whisper)}
          title={whisper ? (isGm ? 'Privado: solo tú ves el resultado; los jugadores solo oyen los dados' : 'Privado: solo lo ve el DM') : 'Público: lo ven todos y los dados caen sobre el mapa'}
        >
          {whisper ? (isGm ? 'Privado' : 'Solo al DM') : 'Público'}
        </button>
        <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} placeholder="Mensaje o /r 2d6+3" title="/r 2d6+3 # daño tira dados · /w mensaje secreto" maxLength={1000} />
        <button className="btn small primary">Enviar</button>
      </form>
    </section>
  );
}

function Message({ m, me, target, onApply }: { m: ChatMessage; me: string; target: Token | null; onApply: (amount: number) => void }) {
  const time = new Date(m.at).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
  if (m.system) return <div className="msg system">{m.text}</div>;
  const { roll } = m;
  const damage = !!roll && roll.total > 0 && !roll.terms.some((t) => /d20/.test(t.expr));
  return (
    <div className={`msg ${roll ? `roll ${roll.crit ?? ''}` : ''} ${m.author === me ? 'mine' : ''} ${m.whisper ? 'whisper' : ''}`}>
      <div className="msg-head">
        <strong className={m.isGm ? 'gm-name' : ''}>{m.author}</strong>
        {m.whisper && <span className="pill">{m.to ? (m.to.toLowerCase() === me.toLowerCase() ? 'privado para ti' : `privado para ${m.to}`) : 'privado'}</span>}
        <time className="muted">{time}</time>
      </div>
      {roll ? (
        <>
          {m.label && <div className="roll-label">{m.label}</div>}
          <div className="roll-body">
            <span className="roll-total">{roll.total}</span>
            <div className="roll-detail">
              <span className="roll-dice">
                {roll.terms.map((t, i) => {
                  const remaining = [...t.kept];
                  return t.rolls.map((r, j) => {
                    const k = remaining.indexOf(r);
                    if (k >= 0) remaining.splice(k, 1);
                    return (
                      <b key={`${i}-${j}`} className={k < 0 ? 'dropped' : ''} title={k < 0 ? 'No cuenta' : t.expr}>
                        {t.expr.startsWith('-') ? '−' : ''}
                        {r}
                      </b>
                    );
                  });
                })}
                {roll.modifier !== 0 && <span>{roll.modifier > 0 ? `+ ${roll.modifier}` : `− ${-roll.modifier}`}</span>}
              </span>
              <code>{roll.expression}</code>
            </div>
            {roll.crit && <span className="crit-tag">{roll.crit === 'hit' ? '¡Crítico!' : 'Pifia'}</span>}
          </div>
          {target && !m.applied && damage && (
            <div className="apply-row">
              <span className="muted small">A {target.name}:</span>
              <button className="btn tiny danger" onClick={() => onApply(roll.total)} title={`Restar ${roll.total} PG`}>
                Daño {roll.total}
              </button>
              <button className="btn tiny" onClick={() => onApply(Math.floor(roll.total / 2))} title="Mitad del daño (salvación superada o resistencia)">
                ½
              </button>
              <button className="btn tiny" onClick={() => onApply(roll.total * 2)} title="Doble daño (vulnerabilidad)">
                ×2
              </button>
              <button className="btn tiny heal" onClick={() => onApply(-roll.total)} title={`Curar ${roll.total} PG`}>
                Curar
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="msg-text">{m.text}</div>
      )}
    </div>
  );
}
