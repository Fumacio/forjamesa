// Guía para dirigir la primera partida: los pasos se marcan solos según cómo está la campaña.
import { useState } from 'react';
import type { CampaignView } from '../../shared/types.ts';
import { Icon } from './ui.tsx';

export type GuideTarget = 'editor' | 'personajes' | 'bestiario' | 'invitar' | 'iniciativa';
interface Step {
  title: string;
  text: string;
  go: GuideTarget;
  label: string;
  done: boolean;
}

export function guideSteps(s: CampaignView): Step[] {
  const on = (kind: 'pc' | 'monster') => s.tokens.some((t) => t.kind === kind && !t.prop);
  return [
    {
      title: 'Elegir un escenario',
      text: 'En el editor, la pestaña «Escenas» trae mapas ya armados. También se puede cambiar el suelo o subir una imagen propia.',
      go: 'editor',
      label: 'Abrir el editor',
      done: (s.mapList?.length ?? 0) > 1 || !!Object.keys(s.map.tiles ?? {}).length || s.tokens.some((t) => t.prop) || s.map.background !== '/textures/mazmorra.jpg',
    },
    {
      title: 'Cargar los personajes',
      text: 'Se crean desde cero o se importan de Nivel20 pegando la ficha. Cada jugador también puede hacer el suyo al entrar.',
      go: 'personajes',
      label: 'Abrir personajes',
      done: s.characters.length > 0,
    },
    {
      title: 'Invitar al grupo',
      text: 'Con el enlace o el código de la mesa, los jugadores entran desde el navegador, sin registrarse.',
      go: 'invitar',
      label: 'Ver el enlace',
      done: s.online.some((o) => !o.isGm) || s.characters.some((c) => c.player) || s.chat.some((m) => !m.isGm),
    },
    {
      title: 'Poner a los personajes en el mapa',
      text: 'En Iniciativa, «Añadir» tiene un botón para poner a todo el grupo junto. De a uno, se arrastran desde la lista de Personajes hasta la casilla.',
      go: 'iniciativa',
      label: 'Ver iniciativa',
      done: on('pc'),
    },
    {
      title: 'Sumar enemigos',
      text: 'El bestiario tiene 317 criaturas. Se pueden dejar ocultas hasta que el grupo las encuentre.',
      go: 'bestiario',
      label: 'Abrir el bestiario',
      done: on('monster'),
    },
    {
      title: 'Empezar un combate',
      text: 'En Iniciativa: aparecen quienes van a pelear y «Empezar» arranca la ronda. Después, cada uno actúa desde la barra de abajo.',
      go: 'iniciativa',
      label: 'Ver iniciativa',
      done: s.combat.active || s.combat.log.length > 0,
    },
    {
      title: 'Guardar el acceso de DM',
      text: 'El acceso queda solo en este navegador. Un código de recuperación permite volver a entrar desde cualquier otro.',
      go: 'invitar',
      label: 'Crear el código',
      done: !!s.hasRecovery,
    },
  ];
}

export default function Guide({ state, onGo, onClose, small }: { state: CampaignView; onGo: (t: GuideTarget) => void; onClose: () => void; small: boolean }) {
  const steps = guideSteps(state);
  const next = steps.findIndex((s) => !s.done);
  const [open, setOpen] = useState(!small);
  const [picked, setPicked] = useState<number | null>(null);
  const current = picked ?? next;
  const done = steps.filter((s) => s.done).length;

  if (!open)
    return (
      <button className="guide-pill sheet-paper" onClick={() => setOpen(true)}>
        <Icon name="diario" size={17} /> Guía {done}/{steps.length}
      </button>
    );
  return (
    <section className="guide sheet-paper" aria-label="Guía para la primera partida">
      <header>
        <h4>{next < 0 ? 'Todo listo para jugar' : 'Preparar la primera partida'}</h4>
        <span className="muted">
          {done}/{steps.length}
        </span>
        <button className="btn ghost tiny" onClick={() => setOpen(false)} title="Achicar" aria-label="Achicar la guía">
          –
        </button>
        <button className="btn ghost tiny" onClick={onClose} title="Cerrar (se puede reabrir desde «?»)" aria-label="Cerrar la guía">
          ✕
        </button>
      </header>
      <ol>
        {steps.map((s, i) => (
          <li key={s.title} className={`${s.done ? 'done' : ''} ${i === current ? 'open' : ''}`}>
            <button className="guide-step" aria-expanded={i === current} onClick={() => setPicked(i === current ? null : i)}>
              <i aria-hidden="true">{s.done ? '✓' : i + 1}</i>
              <span>{s.title}</span>
              {s.done && <span className="sr-only"> (hecho)</span>}
            </button>
            {i === current && (
              <div>
                <p>{s.text}</p>
                <button
                  className={`btn small ${s.done ? '' : 'primary'}`}
                  onClick={() => {
                    setPicked(null);
                    if (small) setOpen(false);
                    onGo(s.go);
                  }}
                >
                  {s.label}
                </button>
              </div>
            )}
          </li>
        ))}
      </ol>
      {next < 0 && (
        <button className="btn primary small" onClick={onClose}>
          Cerrar la guía
        </button>
      )}
    </section>
  );
}
