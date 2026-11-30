import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getKnown, remember, savedName, saveName } from '../lib/session.ts';
import { useCampaign } from '../lib/useCampaign.ts';
import { Icon, Logo, Modal } from '../components/ui.tsx';
import MapBoard from '../components/MapBoard.tsx';
import CombatPanel from '../components/CombatPanel.tsx';
import ChatPanel from '../components/ChatPanel.tsx';
import CharactersTab from '../components/CharactersTab.tsx';
import BestiaryTab from '../components/BestiaryTab.tsx';
import JournalPanel from '../components/JournalPanel.tsx';
import QuickBar from '../components/QuickBar.tsx';
import { useTurnAlert } from '../lib/turnAlert.ts';

type Panel = 'personajes' | 'bestiario' | 'diario';

export default function CampaignPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();

  // Permite abrir la campaña como DM desde otro dispositivo con #gm=CLAVE
  const [identity, setIdentity] = useState(() => {
    // ?jugador=Nombre abre la mesa como ese jugador sin tocar la sesión guardada (vista previa del DM)
    const asPlayer = new URLSearchParams(location.search).get('jugador')?.trim().slice(0, 32);
    if (asPlayer) return { gmKey: undefined, name: asPlayer };
    const m = /gm=([\w-]+)/.exec(location.hash);
    if (m) {
      remember({ id, gmKey: m[1] });
      history.replaceState(null, '', location.pathname);
    }
    const k = getKnown(id);
    return { gmKey: k?.gmKey, name: k?.gmKey ? k.playerName || 'Dungeon Master' : k?.playerName ?? '' };
  });

  const conn = useCampaign(id, identity.name, identity.gmKey);
  const { state, dispatch } = conn;
  // Panel lateral abierto junto al tablero (el mapa siempre queda visible)
  const [panel, setPanel] = useState<Panel | null>(null);
  const [showInvite, setShowInvite] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ id: string; n: number } | null>(null);
  const alert = useTurnAlert(state);
  const focusToken = (tokenId: string) => {
    setSelected(tokenId);
    setFocus({ id: tokenId, n: Date.now() });
  };

  // "?" abre la ayuda de atajos
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches('input, textarea, select')) return;
      if (e.key === '?') setShowHelp((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (state) {
      remember({ id, name: state.name });
      document.title = `${state.name} — ForjaMesa`;
    }
  }, [id, state?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  const isGm = !!state?.me.isGm;

  const tabs = useMemo(
    () =>
      [
        { id: 'personajes', label: 'Personajes', icon: 'personajes' },
        ...(isGm ? [{ id: 'bestiario', label: 'Bestiario', icon: 'bestiario' }] : []),
        { id: 'diario', label: 'Diario', icon: 'diario' },
      ] as { id: Panel; label: string; icon: string }[],
    [isGm],
  );

  if (!identity.name && !identity.gmKey) {
    return <JoinPrompt onJoin={(n) => (remember({ id, playerName: n }), saveName(n), setIdentity({ gmKey: undefined, name: n }))} />;
  }

  if (conn.kicked) {
    return (
      <div className="center-screen">
        <p>{conn.kicked}</p>
        <Link className="btn" to="/">
          Volver al inicio
        </Link>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="center-screen">
        <Logo big />
        {conn.error ? (
          <>
            <p className="error-text">{conn.error}</p>
            <button className="btn" onClick={() => nav('/')}>
              Volver
            </button>
          </>
        ) : (
          <p className="muted">Conectando con la mesa…</p>
        )}
      </div>
    );
  }

  const inviteUrl = `${location.origin}/c/${id}`;

  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="nolink">
          <Logo />
        </Link>
        <div className="campaign-title">
          <strong>{state.name}</strong>
          {state.combat.active && <span className="live">En combate · ronda {state.combat.round}</span>}
        </div>
        <nav className="tabs">
          {tabs.map((t) => (
            <button
              key={t.id}
              className={`tab ${panel === t.id ? 'active' : ''}`}
              aria-pressed={panel === t.id}
              title={panel === t.id ? `Cerrar ${t.label.toLowerCase()}` : `Abrir ${t.label.toLowerCase()} al costado`}
              onClick={() => setPanel((cur) => (cur === t.id ? null : t.id))}
            >
              <Icon name={t.icon} size={17} />
              {t.label}
            </button>
          ))}
        </nav>
        <div className="topbar-right">
          <button className="btn small" onClick={() => setShowInvite(true)}>
            Invitar <b className="code">{state.joinCode}</b>
          </button>
          <div className="online" title={state.online.map((o) => o.name + (o.isGm ? ' (DM)' : '')).join(', ')}>
            {state.online.map((o) => (
              <span key={o.name + o.isGm} className={`dot-user ${o.isGm ? 'gm' : ''}`}>
                {o.name.slice(0, 1).toUpperCase()}
              </span>
            ))}
          </div>
          <button
            className="btn ghost small icon-btn"
            onClick={() => alert.setSound(!alert.sound)}
            aria-pressed={alert.sound}
            title={alert.sound ? 'Sonido de aviso de turno activado' : 'Sonido de aviso de turno desactivado'}
          >
            {alert.sound ? '🔔' : '🔕'}
          </button>
          <button className="btn ghost small icon-btn" onClick={() => setShowHelp(true)} title="Atajos de teclado (?)" aria-label="Atajos de teclado">
            ?
          </button>
          <span className={`conn ${conn.connected ? 'ok' : 'bad'}`} title={conn.connected ? 'Conectado' : 'Reconectando…'} />
          <span className="me">
            {state.me.name}
            {isGm && <em className="role gm">DM</em>}
          </span>
        </div>
      </header>

      <main className="content">
          <div className={`table-layout ${panel ? 'with-panel' : ''}`}>
            {panel && (
              <aside className={`side-panel sheet-paper panel-${panel}`} aria-label={tabs.find((t) => t.id === panel)?.label}>
                <div className="side-panel-head">
                  <h3>
                    <Icon name={tabs.find((t) => t.id === panel)?.icon ?? 'diario'} size={20} /> {tabs.find((t) => t.id === panel)?.label}
                  </h3>
                  <button className="btn ghost small" onClick={() => setPanel(null)} aria-label="Cerrar el panel">
                    ✕
                  </button>
                </div>
                <div className="side-panel-body">
                  {panel === 'personajes' && <CharactersTab state={state} dispatch={dispatch} campaignId={id} />}
                  {panel === 'bestiario' && isGm && <BestiaryTab state={state} dispatch={dispatch} onGoToTable={() => {}} />}
                  {panel === 'diario' && <JournalPanel state={state} dispatch={dispatch} />}
                </div>
              </aside>
            )}
            <div className="map-area">
              <MapBoard
                state={state}
                dispatch={dispatch}
                pings={conn.pings}
                sendPing={conn.sendPing}
                campaignId={id}
                selected={selected}
                onSelect={setSelected}
                focus={focus}
              />
              <QuickBar state={state} dispatch={dispatch} selected={selected} />
            </div>
            <aside className="sidebar">
              <CombatPanel state={state} dispatch={dispatch} onFocus={focusToken} selected={selected} />
              <ChatPanel state={state} dispatch={dispatch} target={state.tokens.find((t) => t.id === selected) ?? null} />
            </aside>
          </div>
      </main>

      {conn.toast && <div className="toast">{conn.toast}</div>}

      {showHelp && (
        <Modal title="Atajos de teclado" onClose={() => setShowHelp(false)}>
          <table className="keys">
            <tbody>
              {[
                ['V', 'Mover y seleccionar fichas'],
                ['R', 'Medir distancia'],
                ['P o Alt + clic', 'Señalar un punto para todos'],
                ['C', 'Centrar la cámara en la ficha seleccionada o en la del turno'],
                ['Intro', 'Escribir en el chat'],
                ['Esc', 'Quitar selección y regla'],
                ...(isGm
                  ? [
                      ['N / B', 'Turno siguiente / anterior'],
                      ['F / H', 'Revelar / cubrir niebla'],
                      ['Supr', 'Quitar la ficha seleccionada'],
                    ]
                  : []),
                ['Rueda del ratón', 'Acercar y alejar'],
                ['Arrastrar el fondo o clic derecho', 'Mover la vista'],
                ['?', 'Mostrar esta ayuda'],
              ].map(([k, v]) => (
                <tr key={k}>
                  <td>
                    <kbd>{k}</kbd>
                  </td>
                  <td>{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">
            Con una ficha seleccionada, las tiradas del chat muestran botones para aplicar el daño o la curación a esa ficha.
          </p>
        </Modal>
      )}

      {showInvite && (
        <Modal title="Invitar a la mesa" onClose={() => setShowInvite(false)}>
          <p>Comparte este enlace o el código con tus jugadores:</p>
          <CopyRow value={inviteUrl} />
          <p className="big-code">{state.joinCode}</p>
          {isGm && identity.gmKey && (
            <>
              <hr />
              <p className="muted small">Abre la mesa tal y como la ve un jugador (en otra pestaña):</p>
              <div className="row gap wrap">
                {[...new Set(state.characters.map((c) => c.player).filter(Boolean))].map((p) => (
                  <a key={p} className="btn small" href={`/c/${id}?jugador=${encodeURIComponent(p)}`} target="_blank" rel="noreferrer">
                    Ver como {p}
                  </a>
                ))}
                {!state.characters.some((c) => c.player) && <span className="muted small">Asigna un jugador a algún personaje para usar esta vista.</span>}
              </div>
              <hr />
              <p className="muted small">
                Enlace secreto de DM (para abrir la campaña como DM en otro dispositivo). <b>No lo compartas.</b>
              </p>
              <CopyRow value={`${inviteUrl}#gm=${identity.gmKey}`} secret />
            </>
          )}
        </Modal>
      )}
    </div>
  );
}

function CopyRow({ value, secret }: { value: string; secret?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="copy-row">
      <input readOnly value={secret ? '•'.repeat(24) : value} onFocus={(e) => e.target.select()} />
      <button
        className="btn small"
        onClick={() => {
          navigator.clipboard?.writeText(value).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          });
        }}
      >
        {copied ? '¡Copiado!' : 'Copiar'}
      </button>
    </div>
  );
}

function JoinPrompt({ onJoin }: { onJoin: (name: string) => void }) {
  const [name, setName] = useState(savedName());
  return (
    <div className="center-screen">
      <Logo big />
      <form
        className="card narrow"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) onJoin(name.trim());
        }}
      >
        <h2>Bienvenido, aventurero</h2>
        <p className="muted">¿Cómo te llamas en esta mesa?</p>
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Tu nombre" maxLength={32} />
        <button className="btn primary">Entrar</button>
      </form>
    </div>
  );
}
