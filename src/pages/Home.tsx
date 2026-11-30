import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { CampaignSummary } from '../../shared/types.ts';
import { forget, knownCampaigns, remember, savedName, saveName } from '../lib/session.ts';
import { Logo } from '../components/ui.tsx';

export default function Home() {
  const nav = useNavigate();
  const [known] = useState(knownCampaigns);
  const [summaries, setSummaries] = useState<Record<string, CampaignSummary>>({});
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [code, setCode] = useState('');
  const [player, setPlayer] = useState(savedName());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!known.length) return;
    fetch(`/api/campaigns?ids=${known.map((k) => k.id).join(',')}`)
      .then((r) => r.json())
      .then((list: CampaignSummary[]) => setSummaries(Object.fromEntries(list.map((s) => [s.id, s]))))
      .catch(() => {});
  }, [known]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/campaigns', {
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

  async function join(e: React.FormEvent) {
    e.preventDefault();
    if (!player.trim()) return setError('Escribe tu nombre de jugador');
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/join', {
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
      <header className="home-hero">
        <Logo big />
        <p className="tagline">Tu mesa de D&amp;D en el navegador: tablero en tiempo real, iniciativa, fichas, bestiario y dados.</p>
      </header>

      {error && <div className="banner error">{error}</div>}

      <div className="home-grid">
        <form className="card" onSubmit={create}>
          <h2>🛡️ Crear campaña</h2>
          <p className="muted">Serás el Dungeon Master. Comparte el código con tus jugadores.</p>
          <label>
            Nombre
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="La Mina Perdida de Phandelver" maxLength={80} />
          </label>
          <label>
            Descripción
            <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={3} placeholder="Opcional" maxLength={500} />
          </label>
          <button className="btn primary" disabled={busy}>
            Crear y entrar como DM
          </button>
        </form>

        <form className="card" onSubmit={join}>
          <h2>🎲 Unirse a una campaña</h2>
          <p className="muted">Pídele el código de 6 caracteres a tu DM.</p>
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
                  </div>
                  <div className="known-meta">
                    {s && <span className="pill">Código {s.joinCode}</span>}
                    {s && <span className="muted small">{s.characters} personajes</span>}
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

      <footer className="home-foot muted small">
        Contenido de monstruos basado en el SRD 5.1 (CC BY 4.0). ForjaMesa no está afiliado a Wizards of the Coast.
      </footer>
    </div>
  );
}
