/** Si la hora (0 a 23) cae en una franja como «16-2», que puede cruzar la medianoche. */
export function inHours(range: string, hour: number): boolean {
  const m = /^\s*(\d{1,2})\s*-\s*(\d{1,2})\s*$/.exec(range);
  if (!m) return false;
  const from = Number(m[1]) % 24;
  const to = Number(m[2]) % 24;
  if (from === to) return true;
  return from < to ? hour >= from && hour < to : hour >= from || hour < to;
}

/** Hora de Argentina (UTC−3 todo el año). */
export const argentinaHour = (now = new Date()) => (now.getUTCHours() + 21) % 24;

/**
 * El plan gratis de Render duerme el servidor tras 15 minutos sin pedidos. Dentro de la franja, el servidor
 * se pide a sí mismo su dirección pública para seguir despierto. Fuera de ella se lo deja dormir, porque
 * las 750 horas gratis del mes se reparten entre todos los servicios de la cuenta.
 */
export function keepAwake(publicUrl: string | undefined, range: string, everyMs = 10 * 60_000) {
  if (!publicUrl) return;
  setInterval(() => {
    if (!inHours(range, argentinaHour())) return;
    fetch(`${publicUrl}/api/health`, { signal: AbortSignal.timeout(30_000) })
      .then((r) => r.body?.cancel())
      .catch((err) => console.warn('No se pudo mantener despierto el servidor:', err instanceof Error ? err.message : err));
  }, everyMs).unref();
}
