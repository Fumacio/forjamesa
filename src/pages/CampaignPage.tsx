import { API_URL } from '../lib/api';
import { ask } from '../lib/dialogs.tsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getKnown, remember, savedName, saveName } from '../lib/session.ts';
import { useCampaign, type CampaignConnection } from '../lib/useCampaign.ts';
import type { CampaignView } from '../../shared/types.ts';
import { Icon, Logo, Modal, Popover } from '../components/ui.tsx';
import { usePhoneView, type PhoneView } from '../lib/usePhone.ts';
import MapBoard from '../components/MapBoard.tsx';
import CombatPanel from '../components/CombatPanel.tsx';
import ChatPanel from '../components/ChatPanel.tsx';
import { isSheet, pasteOf, type Paste } from '../components/ImportWizard.tsx';
import CharactersTab from '../components/CharactersTab.tsx';
import BestiaryTab from '../components/BestiaryTab.tsx';
import JournalPanel from '../components/JournalPanel.tsx';
import QuickBar from '../components/QuickBar.tsx';
import { canControl } from '../components/TokenCard.tsx';
import Guide, { type GuideTarget } from '../components/Guide.tsx';
import Mascota from '../components/Mascota.tsx';
import { useTurnAlert } from '../lib/turnAlert.ts';
import { playDice } from '../lib/sfx.ts';
import BackupModal from '../components/BackupModal.tsx';
import { LootPanel } from '../components/Inventory.tsx';
import AmbiencePanel, { useAmbience } from '../components/AmbiencePanel.tsx';

type Panel = 'personajes' | 'bestiario' | 'diario' | 'botin';
type Side = 'left' | 'right';
interface DockPrefs {
  panelSide: Side; // Personajes / Bestiario / Diario
  sideSide: Side; // Iniciativa y chat
  panelMin: boolean;
  sideMin: boolean;
  chatPct: number; // parte del costado que ocupa el chat
  chatBig: boolean; // historial ampliado: la iniciativa muestra solo los controles
}
const DOCK_KEY = 'forjamesa.paneles';
const readDock = (): DockPrefs => {
  const def: DockPrefs = { panelSide: 'left', sideSide: 'right', panelMin: false, sideMin: false, chatPct: 50, chatBig: false };
  try {
    return { ...def, ...JSON.parse(localStorage.getItem(DOCK_KEY) ?? '{}') };
  } catch {
    return def;
  }
};
const other = (s: Side): Side => (s === 'left' ? 'right' : 'left');

export default function CampaignPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();

  // Permite abrir la campaña como DM desde otro dispositivo con #gm=CLAVE
  const [identity, setIdentity] = useState(() => {
    // ?jugador=Nombre abre la mesa como ese jugador sin tocar la sesión guardada (vista previa del DM)
    const asPlayer = new URLSearchParams(location.search).get('jugador')?.trim().slice(0, 32);
    if (asPlayer) return { gmKey: undefined, name: asPlayer, pin: undefined as string | undefined, previewKey: getKnown(id)?.gmKey };
    const m = /gm=([\w-]+)/.exec(location.hash);
    if (m) {
      remember({ id, gmKey: m[1] });
      history.replaceState(null, '', location.pathname);
    }
    const k = getKnown(id);
    return { gmKey: k?.gmKey, name: k?.gmKey ? k.playerName || 'Dungeon Master' : k?.playerName ?? '', pin: k?.playerPin, previewKey: undefined as string | undefined };
  });

  // Si se pega el enlace #gm=CLAVE con la página ya abierta, solo cambia el hash: se aplica igual
  useEffect(() => {
    const onHash = () => {
      const m = /gm=([\w-]+)/.exec(location.hash);
      if (!m) return;
      remember({ id, gmKey: m[1] });
      history.replaceState(null, '', location.pathname + location.search);
      const k = getKnown(id);
      setIdentity({ gmKey: m[1], name: k?.playerName || 'Dungeon Master', pin: undefined, previewKey: undefined });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [id]);

  const conn = useCampaign(id, identity.name, identity.gmKey, identity.pin, identity.previewKey);
  const { state, dispatch } = conn;
  // Panel lateral abierto junto al tablero (el mapa siempre queda visible)
  const [panel, setPanel] = useState<Panel | null>(null);
  const [dock, setDockState] = useState<DockPrefs>(readDock);
  const setDock = (patch: Partial<DockPrefs>) =>
    setDockState((d) => {
      const n = { ...d, ...patch };
      try {
        localStorage.setItem(DOCK_KEY, JSON.stringify(n));
      } catch {
        /* sin almacenamiento */
      }
      return n;
    });
  const openPanel = (id: Panel) => {
    setPanel((cur) => (cur === id && !dock.panelMin ? null : id));
    setDock({ panelMin: false });
  };
  const { phone, view, choose, aiming, unread } = usePhoneView(state?.chat.at(-1)?.id ?? null, state?.chat);
  const [showInvite, setShowInvite] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showBackup, setShowBackup] = useState(false);
  const [showSound, setShowSound] = useState(false);
  const amb = useAmbience(state);
  const [selected, setSelected] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ id: string; n: number } | null>(null);
  const alert = useTurnAlert(state);
  const heard = useRef(new Set<string>());
  useEffect(() => {
    for (const d of conn.dice) {
      if (heard.current.has(d.id)) continue;
      heard.current.add(d.id);
      if (alert.sound) playDice(Math.max(1, d.dice.length || 2));
    }
  }, [conn.dice]); // eslint-disable-line react-hooks/exhaustive-deps
  const focusToken = (tokenId: string) => {
    setSelected(tokenId);
    setFocus({ id: tokenId, n: Date.now() });
  };

  // Pegar una ficha de Nivel20 en cualquier parte de la mesa abre el asistente con ella ya leída
  const [pasted, setPasted] = useState<Paste | null>(null);
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const p = pasteOf(e);
      if (document.querySelector('.wiz-body') || !isSheet(p)) return;
      e.preventDefault();
      setPasted(p);
      setPanel('personajes');
      setDock({ panelMin: false });
      choose('fichas');
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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

  // Guía de la primera partida: sale sola en las campañas vacías y se reabre desde la ayuda
  const [guide, setGuideState] = useState<boolean | null>(null);
  const setGuide = (open: boolean) => {
    setGuideState(open);
    try {
      localStorage.setItem(`forjamesa.guia.${id}`, open ? 'abierta' : 'cerrada');
    } catch {
      /* sin almacenamiento */
    }
  };
  useEffect(() => {
    if (guide !== null || !isGm || !state) return;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(`forjamesa.guia.${id}`);
    } catch {
      /* sin almacenamiento */
    }
    if (saved) setGuideState(saved === 'abierta');
    else setGuide(!state.demo && !state.characters.length && !state.tokens.length);
  }, [isGm, state, guide]); // eslint-disable-line react-hooks/exhaustive-deps
  const guideGo = (t: GuideTarget) => {
    if (t === 'invitar') return setShowInvite(true);
    if (t === 'editor') {
      choose('mapa');
      return void window.dispatchEvent(new CustomEvent('forjamesa:editor', { detail: 'escenas' }));
    }
    if (t === 'iniciativa') {
      choose('turno');
      return setDock({ sideMin: false, chatBig: false });
    }
    choose('fichas');
    setPanel(t);
    setDock({ panelMin: false });
  };

  const tabs = useMemo(
    () =>
      [
        { id: 'personajes', label: 'Personajes', icon: 'personajes' },
        ...(isGm ? [{ id: 'bestiario', label: 'Bestiario', icon: 'bestiario' }] : []),
        { id: 'diario', label: 'Diario', icon: 'diario' },
        ...(isGm || state?.loot?.shown ? [{ id: 'botin', label: 'Botín', icon: 'prop-tesoro' }] : []),
      ] as { id: Panel; label: string; icon: string }[],
    [isGm, state?.loot?.shown],
  );

  if (!identity.name && !identity.gmKey) {
    return <JoinPrompt onJoin={(n) => (remember({ id, playerName: n }), saveName(n), setIdentity({ gmKey: undefined, name: n, pin: undefined, previewKey: undefined }))} />;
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
        {conn.needPin ? (
          <PinPrompt
            message={conn.error ?? ''}
            onPin={(pin) => (remember({ id, playerPin: pin }), setIdentity((i) => ({ ...i, pin })))}
            onOther={() => (remember({ id, playerName: '', playerPin: undefined }), setIdentity({ gmKey: undefined, name: '', pin: undefined, previewKey: undefined }))}
          />
        ) : conn.error ? (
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

  // Preferencias de la mesa: en la barra de arriba o, en el celular, dentro del menú «⋯»
  const extras = (
    <>
      {isGm && identity.gmKey && (
        <button className="btn small ghost" onClick={() => setShowBackup(true)} title="Descargar o cargar copias de la campaña">
          Copias
        </button>
      )}
    </>
  );
  const sounds = (
    <>
      <button
        className="btn ghost small icon-btn"
        onClick={() => alert.setSound(!alert.sound)}
        aria-pressed={alert.sound}
        title={alert.sound ? 'Sonidos activados (dados y aviso de turno)' : 'Sonidos desactivados'}
      >
        {alert.sound ? '🔔' : '🔕'}
        {phone && (alert.sound ? ' Sonidos activados' : ' Sonidos desactivados')}
      </button>
      <span className="amb-anchor">
        <button className={`btn ghost small icon-btn ${amb.playing && !amb.prefs.muted ? 'playing' : ''}`} onClick={() => setShowSound((v) => !v)} aria-expanded={showSound} title="Música y sonido de ambiente" aria-label="Música y sonido de ambiente">
          {amb.playing && !amb.prefs.muted ? '♫' : '♪'}
          {phone && ' Música y ambiente'}
        </button>
        {showSound && <AmbiencePanel state={state} dispatch={dispatch} campaignId={id} gmKey={identity.gmKey} prefs={amb.prefs} update={amb.update} onClose={() => setShowSound(false)} />}
      </span>
      <button className="btn ghost small icon-btn" onClick={() => setShowHelp(true)} title="Ayuda y atajos (?)" aria-label="Ayuda y atajos">
        ?{phone && ' Ayuda'}
      </button>
    </>
  );
  const shown: Panel | null = phone ? (panel ?? 'personajes') : panel;
  const myTurn = state.combat.active && state.tokens.some((t) => t.id === state.combat.turnTokenId && canControl(state, t));

  return (
    <div className={`app ${phone ? `phone view-${view} ${aiming ? 'aiming' : ''}` : ''}`}>
      <header className="topbar">
        <Link to="/" className="nolink">
          <Logo />
        </Link>
        <div className="campaign-title">
          <strong>{state.name}</strong>
          {state.combat.active && (
            <span className="live" title={`En combate · ronda ${state.combat.round}`}>
              ⚔ Ronda {state.combat.round}
            </span>
          )}
        </div>
        <nav className="tabs">
          {tabs.map((t) => (
            <button
              key={t.id}
              className={`tab ${panel === t.id ? 'active' : ''}`}
              aria-pressed={panel === t.id}
              title={panel === t.id ? `Cerrar ${t.label.toLowerCase()}` : `Abrir ${t.label.toLowerCase()} al costado`}
              onClick={() => openPanel(t.id)}
            >
              <Icon name={t.icon} size={17} />
              <span className="tab-label">{t.label}</span>
            </button>
          ))}
        </nav>
        <div className="topbar-right">
          {!phone && extras}
          <button className="btn small" onClick={() => setShowInvite(true)}>
            Invitar {!phone && <b className="code">{state.joinCode}</b>}
          </button>
          <div className="online" title={state.online.map((o) => o.name + (o.isGm ? ' (DM)' : '')).join(', ')}>
            {state.online.map((o) => (
              <span key={o.name + o.isGm} className={`dot-user ${o.isGm ? 'gm' : ''}`}>
                {o.name.slice(0, 1).toUpperCase()}
              </span>
            ))}
          </div>
          {phone ? (
            <Popover label="Más opciones" button="⋯">
              {extras}
              {sounds}
            </Popover>
          ) : (
            sounds
          )}
          <span className={`conn ${conn.connected ? 'ok' : 'bad'}`} title={conn.connected ? 'Conectado' : 'Reconectando…'} />
          <span className="me">
            {state.me.name}
            {isGm && <em className="role gm">DM</em>}
          </span>
        </div>
      </header>

      <main className="content">
        {(() => {
          const info = tabs.find((t) => t.id === shown);
          const panelEl = !shown ? null : dock.panelMin && !phone ? (
            <div key="panel" className={`rail rail-panel at-${dock.panelSide}`}>
              <button onClick={() => setDock({ panelMin: false })} title={`Mostrar ${info?.label.toLowerCase()}`}>
                <Icon name={info?.icon ?? 'diario'} size={20} />
                <span>{info?.label}</span>
              </button>
            </div>
          ) : (
            <aside key="panel" className={`side-panel sheet-paper panel-${shown} at-${dock.panelSide}`} aria-label={info?.label}>
              {phone && (
                <nav className="tabs phone-tabs">
                  {tabs.map((t) => (
                    <button key={t.id} className={`tab ${shown === t.id ? 'active' : ''}`} aria-pressed={shown === t.id} onClick={() => setPanel(t.id)}>
                      {t.label}
                    </button>
                  ))}
                </nav>
              )}
              <div className="side-panel-head">
                <h3>
                  <Icon name={info?.icon ?? 'diario'} size={20} /> {info?.label}
                </h3>
                <div className="row">
                  <button className="btn ghost small" onClick={() => setDock({ panelSide: other(dock.panelSide) })} title="Mover al otro lado" aria-label="Mover al otro lado">
                    ⇄
                  </button>
                  <button className="btn ghost small" onClick={() => setDock({ panelMin: true })} title="Guardar en el costado" aria-label="Guardar en el costado">
                    {dock.panelSide === 'left' ? '«' : '»'}
                  </button>
                  <button className="btn ghost small" onClick={() => setPanel(null)} title="Cerrar" aria-label="Cerrar el panel">
                    ✕
                  </button>
                </div>
              </div>
              <div className="side-panel-body">
                {shown === 'personajes' && <CharactersTab state={state} dispatch={dispatch} campaignId={id} pasted={pasted} onPasted={() => setPasted(null)} />}
                {shown === 'bestiario' && isGm && <BestiaryTab state={state} dispatch={dispatch} onGoToTable={() => {}} />}
                {shown === 'diario' && <JournalPanel state={state} dispatch={dispatch} />}
                {shown === 'botin' && <LootPanel state={state} dispatch={dispatch} />}
              </div>
            </aside>
          );
          const sideEl = dock.sideMin && !phone ? (
            <div key="side" className={`rail rail-side at-${dock.sideSide}`}>
              <button onClick={() => setDock({ sideMin: false })} title="Mostrar iniciativa y chat">
                <Icon name="espadas" size={20} />
                <span>{state.combat.active ? `Ronda ${state.combat.round}` : 'Iniciativa'}</span>
              </button>
              <button onClick={() => setDock({ sideMin: false })} title="Mostrar iniciativa y chat">
                <Icon name="d20" size={20} />
                <span>Chat y dados</span>
              </button>
            </div>
          ) : (
            <aside key="side" className={`sidebar at-${dock.sideSide} ${dock.chatBig && !phone ? 'chat-big' : ''}`} style={{ ['--chat' as string]: `${dock.chatPct}%` }}>
              <div className="dock-bar">
                <span>Iniciativa y chat</span>
                <span className="spacer" />
                <button className="btn ghost tiny" onClick={() => setDock({ sideSide: other(dock.sideSide) })} title="Mover al otro lado" aria-label="Mover iniciativa y chat al otro lado">
                  ⇄
                </button>
                <button className="btn ghost tiny" onClick={() => setDock({ sideMin: true })} title="Guardar en el costado" aria-label="Guardar iniciativa y chat en el costado">
                  {dock.sideSide === 'left' ? '«' : '»'}
                </button>
              </div>
              <CombatPanel state={state} dispatch={dispatch} onFocus={focusToken} selected={selected} />
              {!dock.chatBig && <SplitHandle pct={dock.chatPct} onChange={(chatPct) => setDock({ chatPct })} />}
              <ChatPanel state={state} dispatch={dispatch} target={state.tokens.find((t) => t.id === selected) ?? null} big={dock.chatBig} onBig={(chatBig) => setDock({ chatBig })} />
            </aside>
          );
          // El panel queda pegado al mapa; iniciativa y chat, hacia el borde
          const left = [dock.sideSide === 'left' && sideEl, dock.panelSide === 'left' && panelEl];
          const right = [dock.panelSide === 'right' && panelEl, dock.sideSide === 'right' && sideEl];
          return (
            <div className="table-layout docked">
              <div className="dock dock-left">{left}</div>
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
                  dice={conn.dice}
                  fx={conn.fx}
                  pops={conn.pops}
                />
                <QuickBar state={state} dispatch={dispatch} selected={selected} onFocus={focusToken} />
                <Mascota />
                {isGm && guide && <Guide state={state} onGo={guideGo} onClose={() => setGuide(false)} small={phone} />}
              </div>
              <div className="dock dock-right">{right}</div>
            </div>
          );
        })()}
      </main>

      {phone && (
        <nav className="phone-bar" aria-label="Vistas de la mesa">
          {(
            [
              ['mapa', 'Mapa', 'mapa'],
              ['turno', 'Turno', 'espadas'],
              ['dados', 'Dados', 'd20'],
              ['fichas', isGm ? 'Fichas' : 'Ficha', 'personajes'],
            ] as [PhoneView, string, string][]
          ).map(([v, label, icon]) => (
            <button key={v} className={view === v ? 'on' : ''} aria-pressed={view === v} onClick={() => choose(v)}>
              <Icon name={icon} size={22} />
              {label}
              {v === 'turno' && myTurn && <i className="mine" title="Es tu turno" />}
              {v === 'dados' && unread > 0 && <i className="count">{unread > 9 ? '9+' : unread}</i>}
            </button>
          ))}
        </nav>
      )}

      {conn.toast && <div className="toast">{conn.toast}</div>}

      {showHelp && (
        <Modal title="Ayuda" onClose={() => setShowHelp(false)}>
          {isGm && (
            <p className="row gap">
              <button
                className="btn small primary"
                onClick={() => {
                  setGuide(true);
                  choose('mapa');
                  setShowHelp(false);
                }}
              >
                Ver la guía para empezar
              </button>
            </p>
          )}
          <table className="keys">
            <tbody>
              {[
                ['V', 'Mover y seleccionar fichas'],
                ['R', 'Medir distancia'],
                ['P o Alt + clic', 'Señalar un punto para todos'],
                ['C', 'Centrar la cámara en la ficha seleccionada o en la del turno'],
                ['Intro', 'Escribir en el chat'],
                ['Esc', 'Quitar selección y regla, o cancelar lo que estás apuntando'],
                ['Clic derecho en una ficha', 'Menú: daño, estados, luz, ocultar, duplicar, quitar'],
                ['Ctrl + clic / Ctrl + arrastrar', 'Elegir varias fichas a la vez y moverlas juntas'],
                ['Clic en una puerta', 'Abrirla o cerrarla (los jugadores, con su ficha al lado)'],
                ...(isGm
                  ? [
                      ['N / B', 'Turno siguiente / anterior'],
                      ['F / H', 'Revelar / cubrir niebla'],
                      ['Supr', 'Quitar la ficha seleccionada (o las elegidas)'],
                      ['Ctrl + Z / Ctrl + Y', 'Deshacer / rehacer'],
                      ['W / D', 'Dibujar paredes / poner puertas'],
                      ['Mayús + arrastrar', 'Recolocar una ficha en combate sin gastar su movimiento'],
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
          <p className="small">
            Para atacar o lanzar un conjuro: elígelo en la barra de abajo y haz clic en el enemigo en el mapa. Las áreas se colocan con un clic y se confirman con «Lanzar».
            En combate cada ficha tiene una acción, una acción adicional, una reacción y su velocidad en pies. Lo gastado vuelve al empezar su próximo turno.
            {isGm && ' Puedes devolver algo con un clic en su marca, o desactivar «Limitar acciones y movimiento» en Iniciativa.'}
          </p>
          <p className="muted small">
            Con una ficha seleccionada, las tiradas del chat muestran botones para aplicar el daño o la curación a esa ficha.
          </p>
        </Modal>
      )}

      {showBackup && identity.gmKey && <BackupModal campaignId={id} name={state.name} gmKey={identity.gmKey} onClose={() => setShowBackup(false)} />}

      {showInvite && (
        <Modal title="Invitar a la mesa" onClose={() => setShowInvite(false)}>
          <p>Comparte este enlace o el código con tus jugadores:</p>
          <CopyRow value={inviteUrl} />
          <p className="big-code">{state.joinCode}</p>
          {!identity.previewKey && <PinSettings state={state} conn={conn} onSaved={(pin) => remember({ id, playerPin: pin ?? undefined })} />}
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
              <h4>Tu acceso de DM</h4>
              {!state.demo && <Recovery campaignId={id} gmKey={identity.gmKey} name={state.name} exists={!!state.hasRecovery} />}
              <p className="muted small">
                Enlace secreto para abrir la campaña como DM en otro dispositivo. <b>No lo compartas.</b>
              </p>
              <CopyRow value={`${inviteUrl}#gm=${identity.gmKey}`} secret />
            </>
          )}
        </Modal>
      )}
    </div>
  );
}

/** Barra entre la iniciativa y el chat: se arrastra (o se mueve con las flechas) para repartir el alto. */
function SplitHandle({ pct, onChange }: { pct: number; onChange: (n: number) => void }) {
  const clamp = (n: number) => Math.round(Math.max(30, Math.min(80, n)));
  return (
    <div
      className="split-handle"
      role="separator"
      aria-orientation="horizontal"
      aria-label="Repartir el alto entre iniciativa y chat"
      aria-valuenow={pct}
      aria-valuemin={30}
      aria-valuemax={80}
      tabIndex={0}
      title="Arrastra para agrandar el chat o la iniciativa"
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const r = e.currentTarget.parentElement!.getBoundingClientRect();
        onChange(clamp(((r.bottom - e.clientY) / r.height) * 100));
      }}
      onKeyDown={(e) => {
        const d = e.key === 'ArrowUp' ? 5 : e.key === 'ArrowDown' ? -5 : 0;
        if (!d) return;
        e.preventDefault();
        onChange(clamp(pct + d));
      }}
    />
  );
}

function PinPrompt({ message, onPin, onOther }: { message: string; onPin: (pin: string) => void; onOther: () => void }) {
  const [pin, setPin] = useState('');
  return (
    <form
      className="card narrow"
      onSubmit={(e) => {
        e.preventDefault();
        if (pin.trim()) onPin(pin.trim());
      }}
    >
      <p className="error-text">{message}</p>
      <input autoFocus type="password" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="PIN" maxLength={32} aria-label="PIN del jugador" />
      <div className="row gap">
        <button className="btn primary">Entrar</button>
        <button type="button" className="btn ghost" onClick={onOther}>
          Usar otro nombre
        </button>
      </div>
    </form>
  );
}

/** Proteger el propio nombre con PIN (jugador) o quitar PIN olvidados (DM). */
function PinSettings({ state, conn, onSaved }: { state: CampaignView; conn: CampaignConnection; onSaved: (pin: string | null) => void }) {
  const [pin, setPin] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const save = async (value: string | null) => {
    const err = await conn.setPin(value);
    setMsg(err ?? (value ? 'PIN guardado: lo vas a necesitar para entrar desde otro dispositivo.' : 'PIN quitado.'));
    if (!err) {
      onSaved(value);
      setPin('');
    }
  };
  if (state.me.isGm) {
    if (!state.pinned?.length) return null;
    return (
      <>
        <hr />
        <p className="muted small">Jugadores con PIN. Si alguno lo olvidó, quítaselo:</p>
        <div className="row gap wrap">
          {state.pinned.map((n) => (
            <button key={n} className="btn small ghost" onClick={async () => setMsg((await conn.clearPin(n)) ?? `PIN de ${n} quitado.`)}>
              Quitar PIN de {n}
            </button>
          ))}
        </div>
        {msg && <p className="muted small">{msg}</p>}
      </>
    );
  }
  return (
    <>
      <hr />
      <p className="muted small">
        {state.hasPin
          ? `${state.me.name} está protegido con PIN: nadie más puede entrar con tu nombre.`
          : `Protege a ${state.me.name} con un PIN para que nadie más entre con tu nombre.`}
      </p>
      <form
        className="row gap"
        onSubmit={(e) => {
          e.preventDefault();
          if (pin.trim()) void save(pin.trim());
        }}
      >
        <input type="password" value={pin} onChange={(e) => setPin(e.target.value)} placeholder={state.hasPin ? 'PIN nuevo' : 'PIN (4 o más caracteres)'} minLength={4} maxLength={32} aria-label="PIN" />
        <button className="btn small">{state.hasPin ? 'Cambiar' : 'Guardar PIN'}</button>
        {state.hasPin && (
          <button type="button" className="btn small ghost" onClick={() => void save(null)}>
            Quitar
          </button>
        )}
      </form>
      {msg && <p className="muted small">{msg}</p>}
    </>
  );
}

/** Código para volver a entrar como DM si se borran los datos del navegador. */
function Recovery({ campaignId, gmKey, name, exists }: { campaignId: string; gmKey: string; name: string; exists: boolean }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const make = async () => {
    if (exists && !(await ask('El código anterior deja de servir. ¿Crear otro?', { confirm: 'Crear otro' }))) return;
    setError('');
    try {
      const res = await fetch(`${API_URL}/api/campaigns/${campaignId}/recovery`, { method: 'POST', headers: { 'x-gm-key': gmKey } });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setCode(data.code);
    } catch (e) {
      setError((e as Error).message || 'No se pudo crear el código');
    }
  };
  const mail = `mailto:?subject=${encodeURIComponent(`Código de DM de «${name}»`)}&body=${encodeURIComponent(`Código para recuperar la campaña «${name}» en ${location.origin}:\n\n${code}\n\nQuien lo tenga puede dirigirla: no lo compartas.`)}`;
  if (code)
    return (
      <div className="recovery">
        <p>Guárdalo ahora, porque no se vuelve a mostrar:</p>
        <CopyRow value={code} />
        <a className="btn small" href={mail}>
          Enviármelo por correo
        </a>
      </div>
    );
  return (
    <div className="recovery">
      <p className="muted small">
        {exists ? 'Ya tienes un código de recuperación. Si lo perdiste, crea otro.' : 'Tu acceso está guardado solo en este navegador. Con un código puedes recuperarlo si borras los datos o cambias de dispositivo.'}
      </p>
      <button className={`btn small ${exists ? '' : 'primary'}`} onClick={make}>
        {exists ? 'Crear otro código' : 'Crear código de recuperación'}
      </button>
      {error && <p className="error-text">{error}</p>}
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
