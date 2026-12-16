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
    CREATE TABLE IF NOT EXISTS files (name text PRIMARY KEY, data bytea NOT NULL)`);
  const dir = path.join(dataDir, 'campaigns');
  fs.mkdirSync(dir, { recursive: true });
  const { rows } = await pool.query<{ id: string; data: string }>('SELECT id, data FROM campaigns');
  for (const r of rows) fs.writeFileSync(path.join(dir, `${r.id.replace(/[^\w-]/g, '')}.json`), r.data);
  const files = await pool.query<{ name: string }>('SELECT name FROM files');
  for (const f of files.rows) saved.add(f.name);
  console.log(`Postgres: ${rows.length} campañas y ${files.rows.length} archivos guardados.`);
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
    saved.add(name);
    inOrder(`f:${name}`, () => pool.query('INSERT INTO files (name, data) VALUES ($1, $2) ON CONFLICT (name) DO NOTHING', [name, fs.readFileSync(file)]));
  }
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
