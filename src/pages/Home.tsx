import { API_URL } from '../lib/api';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { CampaignSummary } from '../../shared/types.ts';
import { forget, myCampaigns, remember, rememberDemo, savedName, saveName } from '../lib/session.ts';
import { Avatar, classIcon, Logo, Modal } from '../components/ui.tsx';

/** Espera a que el servidor responda: si estaba dormido, los primeros pedidos fallan. */
async function serverReady() {
  const until = Date.now() + 90_000;
  while (Date.now() < until) {
    if (await fetch(`${API_URL}/api/health`).then((r) => r.ok, () => false)) return;
    await new Promise((r) => setTimeout(r, 2500));
  }
  throw new Error('El servidor no respondió. Prueba de nuevo en un minuto.');
}

export default function Home() {
  const nav = useNavigate();
  const [known] = useState(myCampaigns);
  const [summaries, setSummaries] = useState<Record<string, CampaignSummary>>({});
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [code, setCode] = useState('');
  const [player, setPlayer] = useState(savedName());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [demo, setDemo] = useState<'no' | 'abriendo' | 'despertando'>('no');

  // El servidor gratis se duerme: se lo despierta apenas alguien entra, antes de que toque nada
  useEffect(() => {
    fetch(`${API_URL}/api/health`).catch(() => {});
  }, []);

  useEffect(() => {
    if (!known.length) return;
    fetch(`${API_URL}/api/campaigns?ids=${known.map((k) => k.id).join(',')}`)
      .then((r) => r.json())
      .then((list: CampaignSummary[]) => setSummaries(Object.fromEntries(list.map((s) => [s.id, s]))))
      .catch(() => {});
  }, [known]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(API_URL + '/api/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, description: desc }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      remember({ id: data.id, name: name || 'Nueva campaña', gmKey: data.gmKey });
      nav(`/c/${data.id}`);
    } catch (err) {
      setError((err as Error).message || 'No se pudo crear la campaña');
    } finally {
      setBusy(false);
    }
  }

  async function openDemo() {
    setDemo('abriendo');
    setError(null);
    const slow = window.setTimeout(() => setDemo('despertando'), 4000);
    try {
      await serverReady();
      const res = await fetch(API_URL + '/api/demo', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      rememberDemo(data.id, data.name, data.gmKey);
      nav(`/c/${data.id}`);
    } catch (err) {
      setError((err as Error).message || 'No se pudo abrir la demo');
      setDemo('no');
    } finally {
      window.clearTimeout(slow);
    }
  }

  async function join(e: React.FormEvent) {
    e.preventDefault();
    if (!player.trim()) return setError('Escribe tu nombre de jugador');
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(API_URL + '/api/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      saveName(player.trim());
      remember({ id: data.id, name: data.name, playerName: player.trim() });
      nav(`/c/${data.id}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="home">
      <header className="hero">
        <div className="hero-art" aria-hidden />
        <div className="hero-text">
          <Logo big />
          <p className="tagline">
            Extiende el mapa, tira iniciativa y juega D&amp;D con tu grupo desde el navegador. Todos ven el mismo tablero al mismo tiempo.
          </p>
          <div className="hero-demo">
            <button className="btn primary" onClick={openDemo} disabled={demo !== 'no'}>
              {demo === 'no' ? 'Probar la demo' : 'Abriendo la mesa…'}
            </button>
            <span role="status">
              {demo === 'despertando'
                ? 'El servidor estaba dormido. Puede tardar hasta un minuto.'
                : 'Un combate ya armado, con nueve héroes. Sin registro.'}
            </span>
          </div>
        </div>
        <p className="hero-credit">Carta Marina, Olaus Magnus, 1539</p>
      </header>

      {error && <div className="banner error">{error}</div>}

      <div className="home-grid">
        <form className="card sheet-paper" onSubmit={create}>
          <h2>Dirigir una campaña</h2>
          <p className="muted">Serás el Dungeon Master. Después compartes el código con tus jugadores.</p>
          <label>
            Nombre
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="La Mina Perdida de Phandelver" maxLength={80} />
          </label>
          <label>
            Descripción
            <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={3} placeholder="Opcional" maxLength={500} />
          </label>
          <button className="btn primary" disabled={busy}>
            Crear campaña
          </button>
          <button type="button" className="link" onClick={() => setRecovering(true)}>
            Recuperar una campaña que dirijo
          </button>
        </form>

        <form className="card sheet-paper" onSubmit={join}>
          <h2>Unirse a una mesa</h2>
          <p className="muted">Escribe el código de 6 letras que te dio tu DM.</p>
          <label>
            Código
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="ABC123"
              maxLength={6}
              className="code-input"
              required
            />
          </label>
          <label>
            Tu nombre
            <input value={player} onChange={(e) => setPlayer(e.target.value)} placeholder="Ana" maxLength={32} required />
          </label>
          <button className="btn" disabled={busy}>
            Unirse
          </button>
        </form>
      </div>

      {known.length > 0 && (
        <section className="known">
          <h2>Tus campañas</h2>
          <div className="known-list">
            {known.map((k) => {
              const s = summaries[k.id];
              return (
                <div key={k.id} className="known-item" onClick={() => nav(`/c/${k.id}`)}>
                  <div>
                    <strong>{s?.name ?? k.name}</strong>
                    <span className={`role ${k.gmKey ? 'gm' : ''}`}>{k.gmKey ? 'DM' : `Jugador · ${k.playerName}`}</span>
                    {s?.description && <p className="muted small">{s.description}</p>}
                    {!s && Object.keys(summaries).length > 0 && <p className="muted small">No disponible en este servidor</p>}
                    {s?.roster && s.roster.length > 0 && (
                      <ul className="known-roster" aria-label={`Personajes de ${s.name}`}>
                        {s.roster.map((c, i) => (
                          <li key={i} title={`${c.className} ${c.level}${c.player ? ` · ${c.player}` : ' · PNJ'}`}>
                            <Avatar name={c.name} color={c.color} imageUrl={c.imageUrl} icon={classIcon(c.className)} size={30} />
                            <span>{c.name}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="known-meta">
                    {s && <span className="pill">Código {s.joinCode}</span>}
                    <button
                      className="btn ghost small"
                      title="Quitar de la lista"
                      onClick={(e) => {
                        e.stopPropagation();
                        forget(k.id);
                        location.reload();
                      }}
                    >
                      ✕
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {recovering && <RecoverModal onClose={() => setRecovering(false)} />}

      <footer className="home-foot muted small">
        <p>
          Criaturas basadas en el SRD 5.1 (CC BY 4.0). Íconos de{' '}
          <a href="https://game-icons.net" target="_blank" rel="noreferrer">
            game-icons.net
          </a>{' '}
          (CC BY 3.0). Texturas de{' '}
          <a href="https://polyhaven.com" target="_blank" rel="noreferrer">
            Poly Haven
          </a>{' '}
          (CC0). Portada: Carta Marina de Olaus Magnus (dominio público).
        </p>
        <p>ForjaMesa no está afiliado a Wizards of the Coast.</p>
      </footer>
    </div>
  );
}

/** Vuelve a dar el acceso de DM con el código creado desde la mesa. */
function RecoverModal({ onClose }: { onClose: () => void }) {
  const nav = useNavigate();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal title="Recuperar una campaña" onClose={onClose}>
      <form
        className="recover-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          try {
            await serverReady();
            const res = await fetch(`${API_URL}/api/recover`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            remember({ id: data.id, name: data.name, gmKey: data.gmKey });
            nav(`/c/${data.id}`);
          } catch (err) {
            setError((err as Error).message || 'No se pudo recuperar la campaña');
            setBusy(false);
          }
        }}
      >
        <label>
          Código de recuperación
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="FORJA-XXXX-XXXX-XXXX" autoComplete="off" spellCheck={false} autoFocus required />
        </label>
        <p className="muted small">Lo creaste en la mesa, en «Invitar». Si no llegaste a crearlo, abre la campaña en el navegador donde la dirigías: ahí sigue tu acceso.</p>
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        <button className="btn primary" disabled={busy}>
          {busy ? 'Buscando…' : 'Recuperar'}
        </button>
      </form>
    </Modal>
  );
}
