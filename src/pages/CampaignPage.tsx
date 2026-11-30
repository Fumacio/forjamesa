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
import NotesTab from '../components/NotesTab.tsx';

type Tab = 'mesa' | 'personajes' | 'bestiario' | 'diario';

export default function CampaignPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();

  // Permite abrir la campaña como DM desde otro dispositivo con #gm=CLAVE
  const [identity, setIdentity] = useState(() => {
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
  const [tab, setTab] = useState<Tab>('mesa');
  const [showInvite, setShowInvite] = useState(false);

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
        { id: 'mesa', label: 'Mesa', icon: 'mapa' },
        { id: 'personajes', label: 'Personajes', icon: 'personajes' },
        ...(isGm ? [{ id: 'bestiario', label: 'Bestiario', icon: 'bestiario' }] : []),
        { id: 'diario', label: 'Diario', icon: 'diario' },
      ] as { id: Tab; label: string; icon: string }[],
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
            <button key={t.id} className={`tab ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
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
          <span className={`conn ${conn.connected ? 'ok' : 'bad'}`} title={conn.connected ? 'Conectado' : 'Reconectando…'} />
          <span className="me">
            {state.me.name}
            {isGm && <em className="role gm">DM</em>}
          </span>
        </div>
      </header>

      <main className={`content tab-${tab}`}>
        {tab === 'mesa' && (
          <div className="table-layout">
            <MapBoard state={state} dispatch={dispatch} pings={conn.pings} sendPing={conn.sendPing} campaignId={id} />
            <aside className="sidebar">
              <CombatPanel state={state} dispatch={dispatch} />
              <ChatPanel state={state} dispatch={dispatch} />
            </aside>
          </div>
        )}
        {tab === 'personajes' && <CharactersTab state={state} dispatch={dispatch} campaignId={id} />}
        {tab === 'bestiario' && isGm && <BestiaryTab state={state} dispatch={dispatch} onGoToTable={() => setTab('mesa')} />}
        {tab === 'diario' && <NotesTab state={state} dispatch={dispatch} />}
      </main>

      {conn.toast && <div className="toast">{conn.toast}</div>}

      {showInvite && (
        <Modal title="Invitar a la mesa" onClose={() => setShowInvite(false)}>
          <p>Comparte este enlace o el código con tus jugadores:</p>
          <CopyRow value={inviteUrl} />
          <p className="big-code">{state.joinCode}</p>
          {isGm && identity.gmKey && (
            <>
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
