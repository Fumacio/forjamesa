// Entrada y accesos de la mesa: nombre, PIN de jugador, enlaces y código de recuperación.
import { API_URL } from '../lib/api';
import { ask } from '../lib/dialogs.tsx';
import { useState } from 'react';
import { savedName } from '../lib/session.ts';
import { type CampaignConnection } from '../lib/useCampaign.ts';
import type { CampaignView } from '../../shared/types.ts';
import { Logo } from './ui.tsx';

export function PinPrompt({ message, onPin, onOther }: { message: string; onPin: (pin: string) => void; onOther: () => void }) {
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
export function PinSettings({ state, conn, onSaved }: { state: CampaignView; conn: CampaignConnection; onSaved: (pin: string | null) => void }) {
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
export function Recovery({ campaignId, gmKey, name, exists }: { campaignId: string; gmKey: string; name: string; exists: boolean }) {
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

export function CopyRow({ value, secret }: { value: string; secret?: boolean }) {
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

export function JoinPrompt({ onJoin }: { onJoin: (name: string) => void }) {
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
