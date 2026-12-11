import { useEffect, useRef, useState } from 'react';
import type { CampaignView, ChatMessage, Token } from '../../shared/types.ts';
import type { Dispatch } from '../lib/useCampaign.ts';
import { Icon } from './ui.tsx';
import { canControl } from './TokenCard.tsx';
import { ask } from '../lib/dialogs.tsx';
import { setDiceSkin, setPrivateRoll, useDiceSkin, usePrivateRoll } from '../lib/rollPrefs.ts';
import { DICE_SKINS } from '../../shared/diceSkins.ts';

const DICE = [4, 6, 8, 10, 12, 20, 100];

export default function ChatPanel({ state, dispatch, target }: { state: CampaignView; dispatch: Dispatch; target: Token | null }) {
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

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [state.chat.length]);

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

  return (
    <section className="panel chat">
      <div className="panel-head">
        <h3>Chat y dados</h3>
        <span className="spacer" />
        {isGm && state.chat.length > 0 && (
          <button className="btn tiny ghost" onClick={async () => (await ask('¿Vaciar el chat para todos?', { confirm: 'Vaciar', danger: true })) && dispatch({ type: 'chat/clear' })}>
            Vaciar
          </button>
        )}
      </div>
      <div className="chat-list" ref={listRef}>
        {state.chat.length === 0 && <p className="muted small empty">Escribe un mensaje o /r 1d20+5 para tirar dados.</p>}
        {state.chat.map((m) => (
          <Message key={m.id} m={m} me={state.me.name} target={canApply ? target : null} onApply={apply} />
        ))}
      </div>

      <div className="roll-privacy" role="radiogroup" aria-label="Visibilidad de las tiradas">
        <button role="radio" aria-checked={!whisper} className={!whisper ? 'on' : ''} onClick={() => setPrivateRoll(false)} title="Todos ven el resultado y los dados caen sobre el mapa">
          Pública
        </button>
        <button
          role="radio"
          aria-checked={whisper}
          className={whisper ? 'on' : ''}
          onClick={() => setPrivateRoll(true)}
          title={isGm ? 'Solo tú ves el resultado; los jugadores solo oyen los dados' : 'Solo el DM ve el resultado'}
        >
          {isGm ? 'Privada' : 'Solo al DM'}
        </button>
        <span className="muted small">{whisper ? (isGm ? 'Los jugadores solo oirán los dados.' : 'Solo la verá el DM.') : 'Los dados caerán sobre el mapa.'}</span>
      </div>
      <div className="dice-skins" role="radiogroup" aria-label="Skin de tus dados">
        <span className="muted small">Tus dados</span>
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
        <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} placeholder="Mensaje, /r 2d6+3 # daño, /w secreto" maxLength={1000} />
        <button className="btn small primary">Enviar</button>
      </form>
    </section>
  );
}

function Message({ m, me, target, onApply }: { m: ChatMessage; me: string; target: Token | null; onApply: (amount: number) => void }) {
  const time = new Date(m.at).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
  if (m.system) return <div className="msg system">{m.text}</div>;
  return (
    <div className={`msg ${m.author === me ? 'mine' : ''} ${m.whisper ? 'whisper' : ''}`}>
      <div className="msg-head">
        <strong className={m.isGm ? 'gm-name' : ''}>{m.author}</strong>
        {m.whisper && <span className="muted small"> {m.to ? (m.to.toLowerCase() === me.toLowerCase() ? '(privado para ti)' : `(privado para ${m.to})`) : '(privado)'}</span>}
        <span className="muted small">{time}</span>
      </div>
      {m.roll ? (
        <div className={`roll ${m.roll.crit ?? ''}`}>
          {m.label && <div className="roll-label">{m.label}</div>}
          <div className="roll-body">
            <span className="roll-total">{m.roll.total}</span>
            <span className="roll-detail">
              <code>{m.roll.expression}</code>
              <span>
                {m.roll.terms.map((t, i) => {
                  const remaining = [...t.kept];
                  return (
                    <span key={i} className="term">
                      {t.expr.startsWith('-') ? ' − ' : i > 0 ? ' + ' : ''}[
                      {t.rolls.map((r, j) => {
                        const k = remaining.indexOf(r);
                        if (k >= 0) remaining.splice(k, 1);
                        return (
                          <span key={j} className={k < 0 ? 'dropped' : ''}>
                            {j > 0 ? ', ' : ''}
                            {r}
                          </span>
                        );
                      })}
                      ]
                    </span>
                  );
                })}
                {m.roll.modifier !== 0 && <span>{m.roll.modifier > 0 ? ` + ${m.roll.modifier}` : ` − ${-m.roll.modifier}`}</span>}
              </span>
            </span>
          </div>
          {m.roll.crit === 'hit' && <div className="crit-tag">¡CRÍTICO!</div>}
          {m.roll.crit === 'miss' && <div className="crit-tag">Pifia</div>}
          {target && !m.applied && m.roll.total > 0 && !m.roll.terms.some((t) => /d20/.test(t.expr)) && (
            <div className="apply-row">
              <span className="muted small">A {target.name}:</span>
              <button className="btn tiny danger" onClick={() => onApply(m.roll!.total)} title={`Restar ${m.roll.total} PG`}>
                Daño {m.roll.total}
              </button>
              <button className="btn tiny" onClick={() => onApply(Math.floor(m.roll!.total / 2))} title="Mitad del daño (salvación superada o resistencia)">
                ½
              </button>
              <button className="btn tiny" onClick={() => onApply(m.roll!.total * 2)} title="Doble daño (vulnerabilidad)">
                ×2
              </button>
              <button className="btn tiny heal" onClick={() => onApply(-m.roll!.total)} title={`Curar ${m.roll.total} PG`}>
                Curar
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="msg-text">{m.text}</div>
      )}
    </div>
  );
}
