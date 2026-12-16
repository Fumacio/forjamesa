/**
 * Dirección del servidor cuando la web y la API están en hosts distintos
 * (por ejemplo, la web en Vercel y el servidor en Render). Vacía = mismo origen.
 */
export const API_URL = String(import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');
