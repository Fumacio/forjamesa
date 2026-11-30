// Diálogos propios de la app en lugar de window.confirm/alert: algunos navegadores integrados
// (como el panel del escritorio) cancelan los diálogos nativos sin mostrarlos.
import { useEffect, useRef, useState } from 'react';

interface Request {
  message: string;
  confirmLabel: string;
  cancelLabel: string | null; // null = solo aviso
  danger: boolean;
  resolve: (ok: boolean) => void;
}

let enqueue: ((r: Request) => void) | null = null;

/** Pide confirmación. Devuelve true si el usuario acepta. */
export function ask(message: string, opts: { confirm?: string; cancel?: string; danger?: boolean } = {}): Promise<boolean> {
  return new Promise((resolve) => {
    const req: Request = {
      message,
      confirmLabel: opts.confirm ?? 'Aceptar',
      cancelLabel: opts.cancel ?? 'Cancelar',
      danger: opts.danger ?? false,
      resolve,
    };
    if (enqueue) enqueue(req);
    else resolve(window.confirm(message));
  });
}

/** Muestra un aviso con un único botón. */
export function notify(message: string): Promise<void> {
  return new Promise((resolve) => {
    const req: Request = { message, confirmLabel: 'Entendido', cancelLabel: null, danger: false, resolve: () => resolve() };
    if (enqueue) enqueue(req);
    else {
      window.alert(message);
      resolve();
    }
  });
}

/** Se monta una vez en la raíz de la app. */
export function DialogHost() {
  const [queue, setQueue] = useState<Request[]>([]);
  const okRef = useRef<HTMLButtonElement>(null);
  const current = queue[0];

  useEffect(() => {
    enqueue = (r) => setQueue((q) => [...q, r]);
    return () => {
      enqueue = null;
    };
  }, []);

  const close = (ok: boolean) => {
    current?.resolve(ok);
    setQueue((q) => q.slice(1));
  };

  useEffect(() => {
    if (!current) return;
    okRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [current]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!current) return null;
  return (
    <div className="modal-backdrop dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && current.cancelLabel && close(false)}>
      <div className="modal sheet-paper dialog" role="alertdialog" aria-modal="true" aria-label={current.message}>
        <p className="dialog-msg">{current.message}</p>
        <div className="dialog-actions">
          {current.cancelLabel && (
            <button className="btn" onClick={() => close(false)}>
              {current.cancelLabel}
            </button>
          )}
          <button ref={okRef} className={`btn ${current.danger ? 'danger' : 'primary'}`} onClick={() => close(true)}>
            {current.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
