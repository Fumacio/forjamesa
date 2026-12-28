// Retratos de Nivel20. La ficha la copia y pega cada persona desde su navegador (shared/nivel20.ts); el servidor
// solo baja la imagen, porque el navegador no puede leerla desde otro sitio.
export class ImportError extends Error {}

/** Retrato de la ficha: solo imágenes del propio Nivel20. */
export async function fetchPortrait(url: string): Promise<{ data: Buffer; ext: string }> {
  if (!/^https:\/\/nivel20\.com\/images\/[\w./-]+(\?\d+)?$/.test(url) || url.includes('..')) throw new ImportError('Ese retrato no es de Nivel20');
  const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15_000) }).catch(() => null);
  const ext = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif' }[res?.headers.get('content-type')?.split(';')[0] ?? ''];
  if (!res?.ok || !ext || Number(res.headers.get('content-length') ?? 0) > 10_000_000) throw new ImportError('No se pudo descargar el retrato');
  const data = Buffer.from(await res.arrayBuffer());
  if (data.length > 10_000_000) throw new ImportError('El retrato es demasiado grande');
  return { data, ext };
}
