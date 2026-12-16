import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

/**
 * Copia de las campañas y los archivos subidos en Postgres (DATABASE_URL).
 * Sirve en hostings gratuitos cuyo disco se borra al reiniciar: el disco queda como caché
 * y al arrancar se recuperan las campañas; los archivos se bajan cuando alguien los pide.
 */
const URL = process.env.DATABASE_URL;
const pool = URL ? new pg.Pool({ connectionString: URL, ssl: /localhost|127\.0\.0\.1/.test(URL) ? undefined : { rejectUnauthorized: false }, max: 4 }) : null;
pool?.on('error', (e) => console.error('Postgres:', e.message));

export const dbEnabled = !!pool;

const FILE = /^[\w-]{6,40}\.(png|jpe?g|webp|gif|mp3|ogg|m4a|wav)$/;
const REFS = /\/uploads\/([\w-]{6,40}\.(?:png|jpe?g|webp|gif|mp3|ogg|m4a|wav))/g;
const saved = new Set<string>();
const copies = new Set<string>();
/** Bytes de archivos guardados en la base; el plan gratis de Neon da 0,5 GB. */
let fileBytes = 0;
const FILE_QUOTA = Number(process.env.FILE_QUOTA_MB ?? 380) * 1024 * 1024;

/** Si ya no entra otro archivo de este tamaño en la base. */
export const storageFull = (incoming = 0) => !!pool && fileBytes + incoming > FILE_QUOTA;
const queue = new Map<string, Promise<unknown>>();

/** Ejecuta las escrituras de una misma clave en orden, para que una vieja no pise a una nueva. */
function inOrder(key: string, job: () => Promise<unknown>) {
  const next = (queue.get(key) ?? Promise.resolve()).then(job).catch((e) => console.error(`No se pudo guardar ${key} en Postgres:`, e.message));
  queue.set(key, next);
  void next.finally(() => queue.get(key) === next && queue.delete(key));
}

/** Crea las tablas y escribe en disco las campañas guardadas, antes de que el servidor las lea. */
export async function restoreFromDb(dataDir: string) {
  if (!pool) return;
  await pool.query(`CREATE TABLE IF NOT EXISTS campaigns (id text PRIMARY KEY, data text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE IF NOT EXISTS files (name text PRIMARY KEY, data bytea NOT NULL);
    CREATE TABLE IF NOT EXISTS copies (campaign_id text NOT NULL, at bigint NOT NULL, data text NOT NULL, PRIMARY KEY (campaign_id, at))`);
  const dir = path.join(dataDir, 'campaigns');
  fs.mkdirSync(dir, { recursive: true });
  const { rows } = await pool.query<{ id: string; data: string }>('SELECT id, data FROM campaigns');
  for (const r of rows) fs.writeFileSync(path.join(dir, `${r.id.replace(/[^\w-]/g, '')}.json`), r.data);
  const files = await pool.query<{ name: string; size: string }>('SELECT name, octet_length(data) AS size FROM files');
  for (const f of files.rows) {
    saved.add(f.name);
    fileBytes += Number(f.size);
  }
  const cs = await pool.query<{ campaign_id: string; at: string; data: string }>('SELECT campaign_id, at, data FROM copies');
  for (const r of cs.rows) {
    const d = path.join(dataDir, 'backups', r.campaign_id.replace(/[^\w-]/g, ''));
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, `${Number(r.at)}.json`), r.data);
    copies.add(`${r.campaign_id}:${r.at}`);
  }
  console.log(`Postgres: ${rows.length} campañas, ${cs.rows.length} copias y ${files.rows.length} archivos (${Math.round(fileBytes / 1048576)} MB).`);
}

/** Guarda (o borra, con null) una campaña, y los archivos subidos que usa y aún no están en la base. */
export function saveToDb(id: string, json: string | null, uploadDir: string) {
  if (!pool) return;
  if (json === null) return inOrder(`c:${id}`, () => pool.query('DELETE FROM campaigns WHERE id = $1', [id]));
  inOrder(`c:${id}`, () =>
    pool.query('INSERT INTO campaigns (id, data, updated_at) VALUES ($1, $2, now()) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()', [id, json]),
  );
  for (const [, name] of json.matchAll(REFS)) {
    if (saved.has(name)) continue;
    const file = path.join(uploadDir, name);
    if (!fs.existsSync(file)) continue;
    const data = fs.readFileSync(file);
    if (storageFull(data.length)) {
      console.error(`Sin espacio en Postgres para ${name}`);
      continue;
    }
    saved.add(name);
    fileBytes += data.length;
    inOrder(`f:${name}`, () => pool.query('INSERT INTO files (name, data) VALUES ($1, $2) ON CONFLICT (name) DO NOTHING', [name, data]));
  }
}

/** Deja en la base las mismas copias automáticas de una campaña que hay en disco. */
export function syncCopies(dataDir: string, id: string) {
  if (!pool) return;
  const dir = path.join(dataDir, 'backups', id.replace(/[^\w-]/g, ''));
  const onDisk = fs.existsSync(dir) ? fs.readdirSync(dir).flatMap((f) => (/^\d+\.json$/.test(f) ? [Number(f.slice(0, -5))] : [])) : [];
  inOrder(`k:${id}`, async () => {
    await pool.query('DELETE FROM copies WHERE campaign_id = $1 AND NOT (at = ANY($2::bigint[]))', [id, onDisk]);
    for (const k of [...copies]) if (k.startsWith(`${id}:`) && !onDisk.includes(Number(k.slice(id.length + 1)))) copies.delete(k);
    for (const at of onDisk) {
      if (copies.has(`${id}:${at}`)) continue;
      await pool.query('INSERT INTO copies (campaign_id, at, data) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [id, at, fs.readFileSync(path.join(dir, `${at}.json`), 'utf8')]);
      copies.add(`${id}:${at}`);
    }
  });
}

/** Si un archivo subido no está en disco (tras reiniciar), lo baja de la base. */
export async function fetchFromDb(name: string, uploadDir: string): Promise<boolean> {
  if (!pool || !FILE.test(name) || !saved.has(name)) return false;
  const { rows } = await pool.query<{ data: Buffer }>('SELECT data FROM files WHERE name = $1', [name]);
  if (!rows[0]) return false;
  await fs.promises.writeFile(path.join(uploadDir, name), rows[0].data);
  return true;
}

/** Espera a que terminen las escrituras pendientes (al apagar el servidor). */
export async function drainDb() {
  await Promise.allSettled([...queue.values()]);
  await pool?.end();
}
