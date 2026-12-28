import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { nanoid } from 'nanoid';
import { Server, type Socket } from 'socket.io';
import { Store } from './store.ts';
import { keepAwake } from './awake.ts';
import { demoCampaign } from './demo.ts';
import { RateLimit } from './limits.ts';
import { drainDb, fetchFromDb, restoreFromDb, saveToDb, storageFull, syncCopies } from './db.ts';
import { applyAction, newCampaign, viewFor, ActionError, type Actor } from './reducer.ts';
import { BackupError, deleteCopies, exportCampaign, importCampaign, listCopies, looksLikeMedia, restoreCopy, saveCopy } from './backup.ts';
import { forgetHistory, historyOf, remember, travel } from './history.ts';
import { takePops } from './pops.ts';
import { Sent, type Memo } from './patch.ts';
import { fetchPortrait, ImportError } from './nivel20.ts';
import type { Action, CampaignSummary, ChatMessage, DiceEvent, Ping } from '../shared/types.ts';
import type { Rng } from '../shared/dice.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = process.env.DATA_DIR ?? path.join(ROOT, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const PROD = process.env.NODE_ENV === 'production';
// En producción se usa PORT (lo fijan los hostings); en desarrollo, API_PORT para no chocar con Vite.
const PORT = Number((PROD ? process.env.PORT : process.env.API_PORT) ?? 3001);

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
// Con DATABASE_URL, las campañas guardadas en Postgres vuelven al disco antes de leerlas
await restoreFromDb(DATA_DIR);

// Cada vez que se guarda, se conserva una copia de vez en cuando
const store = new Store(DATA_DIR, (c) => {
  try {
    if (saveCopy(DATA_DIR, c)) syncCopies(DATA_DIR, c.id);
  } catch (e) {
    console.error('No se pudo guardar la copia automática:', e);
  }
});
store.onWrite = (id, json) => saveToDb(id, json, UPLOAD_DIR);
const cryptoRng: Rng = (sides) => crypto.randomInt(1, sides + 1);

// Orígenes de la web que pueden usar la API desde otro host (p. ej. la web en Vercel).
// Lista separada por comas; admite comodines como https://*.vercel.app. Vacío = solo mismo origen.
const ORIGINS = (process.env.CLIENT_ORIGIN ?? '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean)
  .map((o) => new RegExp('^' + o.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^.]+') + '$'));
const allowed = (origin?: string) => !!origin && ORIGINS.some((r) => r.test(origin));

const app = express();
app.set('trust proxy', 1);
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (allowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin!);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'content-type, x-gm-key');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Max-Age', '86400');
  }
  if (req.method === 'OPTIONS') return void res.sendStatus(allowed(origin) ? 204 : 403);
  next();
});
app.get('/api/health', (_req, res) => res.json({ ok: true }));

// Límites por IP para que nadie llene el disco o sature el servidor gratis
const tooMany = 'Demasiados pedidos seguidos: espera un momento y vuelve a intentarlo';
app.use('/api', new RateLimit(300, 60_000).middleware(tooMany));
const createLimit = new RateLimit(10, 60 * 60_000).middleware('Creaste muchas campañas seguidas: espera un rato');
const demoLimit = new RateLimit(20, 60 * 60_000).middleware('Abriste muchas demos seguidas: espera un rato');
const uploadLimit = new RateLimit(40, 10 * 60_000).middleware('Subiste muchos archivos seguidos: espera unos minutos');
const audioLimit = new RateLimit(10, 60 * 60_000).middleware('Subiste mucha música seguida: espera un rato');
const recoverLimit = new RateLimit(12, 10 * 60_000).middleware('Demasiados intentos seguidos: espera unos minutos');
const importLimit = new RateLimit(30, 10 * 60_000).middleware(tooMany);
app.use('/api/restore', express.json({ limit: '150mb' })); // trae las imágenes dentro
app.use(express.json({ limit: '200kb' }));

const summary = (id: string): CampaignSummary | null => {
  const c = store.get(id);
  return c
    ? { id: c.id, name: c.name, description: c.description, joinCode: c.joinCode, updatedAt: c.updatedAt, characters: c.characters.length,
        roster: c.characters.slice(0, 30).map((x) => ({ name: x.name, imageUrl: x.imageUrl, color: x.color, className: x.className, level: x.level, player: x.player })) }
    : null;
};

app.post('/api/campaigns', createLimit, (req, res) => {
  const { name = '', description = '' } = req.body ?? {};
  const c = newCampaign(String(name), String(description));
  const gmKey = store.create(c);
  res.json({ id: c.id, gmKey, joinCode: c.joinCode });
});

// Demo: cada visita recibe su propia mesa temporal, solo en memoria. Se cierran las abandonadas y, si hay demasiadas, la más vieja sin nadie adentro.
const DEMO_HOURS = 12;
const DEMO_MAX = 40;
app.post('/api/demo', demoLimit, (_req, res) => {
  const idle = store.demos().filter((c) => !online(c.id).length);
  const old = Date.now() - DEMO_HOURS * 3_600_000;
  let extra = store.demos().length - DEMO_MAX + 1;
  for (const c of idle) {
    if (c.updatedAt > old && extra <= 0) continue;
    store.delete(c.id);
    forgetHistory(c.id);
    extra--;
  }
  if (extra > 0) return res.status(503).json({ error: 'Hay muchas demos abiertas ahora: prueba en unos minutos' });
  const c = demoCampaign();
  const gmKey = store.create(c, true);
  res.json({ id: c.id, gmKey, name: c.name });
});

app.get('/api/campaigns', (req, res) => {
  const ids = String(req.query.ids ?? '').split(',').filter(Boolean).slice(0, 50);
  res.json(ids.map(summary).filter(Boolean));
});

// Personajes de una campaña del DM, para traerlos a otra
app.get('/api/campaigns/:id/characters', (req, res) => {
  if (!store.checkGmKey(req.params.id, req.get('x-gm-key'))) return res.status(403).json({ error: 'Clave de DM incorrecta' });
  const c = store.get(req.params.id)!;
  res.json({ name: c.name, characters: c.characters });
});

app.post('/api/join', (req, res) => {
  const c = store.byJoinCode(String(req.body?.code ?? ''));
  if (!c) return res.status(404).json({ error: 'No existe ninguna campaña con ese código' });
  res.json(summary(c.id));
});

// Recuperar el acceso de DM: el código se pide desde la mesa y sirve en cualquier dispositivo
app.post('/api/campaigns/:id/recovery', (req, res) => {
  const id = req.params.id;
  if (!store.checkGmKey(id, req.get('x-gm-key'))) return res.status(403).json({ error: 'Clave de DM incorrecta' });
  if (store.isDemo(id)) return res.status(400).json({ error: 'La demo es temporal: no necesita código' });
  res.json({ code: store.newRecovery(id) });
  broadcast(id);
});
app.post('/api/recover', recoverLimit, (req, res) => {
  const found = store.recover(String(req.body?.code ?? ''));
  if (!found) return res.status(404).json({ error: 'Ese código no abre ninguna campaña. Revisa que esté completo; si creaste otro después, solo vale el último.' });
  res.json({ id: found.campaign.id, name: found.campaign.name, gmKey: found.gmKey });
});

app.delete('/api/campaigns/:id', (req, res) => {
  if (!store.checkGmKey(req.params.id, req.get('x-gm-key'))) return res.status(403).json({ error: 'Clave de DM incorrecta' });
  io.to(req.params.id).emit('kicked', 'La campaña fue eliminada');
  store.delete(req.params.id);
  deleteCopies(DATA_DIR, req.params.id);
  syncCopies(DATA_DIR, req.params.id);
  forgetHistory(req.params.id);
  res.json({ ok: true });
});

// ---------- Copias de seguridad ----------
app.get('/api/campaigns/:id/backup', (req, res) => {
  if (!store.checkGmKey(req.params.id, req.get('x-gm-key'))) return res.status(403).json({ error: 'Clave de DM incorrecta' });
  res.json(exportCampaign(store.get(req.params.id)!, UPLOAD_DIR));
});
app.post('/api/restore', createLimit, (req, res) => {
  try {
    const c = importCampaign(req.body, UPLOAD_DIR);
    const gmKey = store.create(c);
    res.json({ id: c.id, gmKey, joinCode: c.joinCode, name: c.name });
  } catch (e) {
    if (!(e instanceof BackupError)) console.error('Restaurar copia:', e);
    res.status(400).json({ error: e instanceof BackupError ? e.message : 'No se pudo leer esa copia' });
  }
});
app.get('/api/campaigns/:id/copies', (req, res) => {
  if (!store.checkGmKey(req.params.id, req.get('x-gm-key'))) return res.status(403).json({ error: 'Clave de DM incorrecta' });
  res.json(listCopies(DATA_DIR, req.params.id));
});
app.post('/api/campaigns/:id/copies/:at', (req, res) => {
  const id = req.params.id;
  if (!store.checkGmKey(id, req.get('x-gm-key'))) return res.status(403).json({ error: 'Clave de DM incorrecta' });
  try {
    restoreCopy(DATA_DIR, store.get(id)!, Number(req.params.at));
    syncCopies(DATA_DIR, id);
    forgetHistory(id);
    store.touch(id);
    broadcast(id);
    res.json({ ok: true });
  } catch (e) {
    if (!(e instanceof BackupError)) console.error('Volver a una copia:', e);
    res.status(400).json({ error: e instanceof BackupError ? e.message : 'No se pudo volver a esa copia' });
  }
});

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    // La extensión sale del tipo, no del nombre que manda el navegador
    filename: (_req, file, cb) => cb(null, `${nanoid(12)}.${/jpe?g$/.test(file.mimetype) ? 'jpg' : file.mimetype.split('/')[1]}`),
  }),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, /^image\/(png|jpe?g|webp|gif)$/.test(file.mimetype)),
});

app.post('/api/campaigns/:id/upload', uploadLimit, (req, res, next) => {
  if (storageFull()) return res.status(507).json({ error: 'Se llenó el espacio gratuito para archivos: borra campañas viejas o usa imágenes más livianas' });
  const c = store.get(req.params.id);
  if (!c) return res.status(404).json({ error: 'Campaña no encontrada' });
  // Cualquier participante puede subir retratos; el DM además mapas.
  next();
}, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Sube una imagen PNG, JPG, WEBP o GIF (máx. 15 MB)' });
  res.json({ url: `/uploads/${req.file.filename}` });
});

// Música del DM
const AUDIO: Record<string, string> = { 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav' };
const uploadAudio = multer({ storage: multer.memoryStorage(), limits: { fileSize: 30 * 1024 * 1024 }, fileFilter: (_req, file, cb) => cb(null, file.mimetype in AUDIO) });
app.post('/api/campaigns/:id/audio', audioLimit, (req, res, next) => {
  if (storageFull()) return res.status(507).json({ error: 'Se llenó el espacio gratuito para archivos: borra campañas viejas o usa imágenes más livianas' });
  if (!store.checkGmKey(req.params.id, req.get('x-gm-key'))) return res.status(403).json({ error: 'Solo el DM puede subir música' });
  next();
}, uploadAudio.single('file'), (req, res) => {
  if (!req.file || !looksLikeMedia(req.file.buffer)) return res.status(400).json({ error: 'Sube un audio MP3, OGG, M4A o WAV (máx. 30 MB)' });
  const file = `${nanoid(12)}.${AUDIO[req.file.mimetype]}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, file), req.file.buffer);
  res.json({ url: `/uploads/${file}` });
});

// Retrato de una ficha de Nivel20: es lo único que se pide allá; la ficha llega pegada por el jugador
app.post('/api/campaigns/:id/nivel20/portrait', importLimit, async (req, res) => {
  if (!store.get(req.params.id)) return res.status(404).json({ error: 'Campaña no encontrada' });
  try {
    const img = await fetchPortrait(String(req.body?.url ?? ''));
    const file = `${nanoid(12)}${img.ext}`;
    await fs.promises.writeFile(path.join(UPLOAD_DIR, file), img.data);
    res.json({ url: `/uploads/${file}` });
  } catch (e) {
    if (!(e instanceof ImportError)) console.error('Retrato de Nivel20:', e);
    res.status(400).json({ error: e instanceof ImportError ? e.message : 'No se pudo traer el retrato' });
  }
});

// Archivos demasiado grandes o peticiones mal formadas: se explica en vez de devolver una página de error
app.use((err: { code?: string; type?: string }, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (!err) return next();
  const big = err.code === 'LIMIT_FILE_SIZE' || err.type === 'entity.too.large';
  res.status(big ? 413 : 400).json({ error: big ? 'El archivo es demasiado grande' : 'No se pudo leer la petición' });
});

app.use('/uploads', async (req, _res, next) => {
  const name = req.path.slice(1);
  if (!fs.existsSync(path.join(UPLOAD_DIR, name))) await fetchFromDb(name, UPLOAD_DIR).catch(() => false);
  next();
});
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d', immutable: true }));

const dist = path.join(ROOT, 'dist');
// Si la web se sirve desde otro host (Vercel), aquí no hay dist y el servidor solo da la API.
if (PROD && fs.existsSync(path.join(dist, 'index.html'))) {
  app.use(express.static(dist));
  app.get(/^(?!\/(api|uploads|socket\.io)\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

const server = http.createServer(app);
const io = new Server(server, {
  maxHttpBufferSize: 1e6,
  // El primer estado viaja entero (después, solo los cambios): comprimido pesa varias veces menos
  perMessageDeflate: { threshold: 2048 },
  ...(ORIGINS.length && { cors: { origin: (o: string | undefined, cb: (e: Error | null, ok?: boolean) => void) => cb(null, !o || allowed(o)) } }),
});

interface SocketData {
  campaignId: string;
  actor: Actor;
  /** Lo último que recibió, para mandarle solo los cambios. Sin esto (webs viejas abiertas) va el estado entero. */
  sent?: Sent;
}

function online(campaignId: string): Actor[] {
  const seen = new Map<string, Actor>();
  for (const [, s] of io.of('/').sockets) {
    const d = s.data as SocketData;
    if (d.campaignId === campaignId) seen.set(`${d.actor.name}|${d.actor.isGm}`, d.actor);
  }
  return [...seen.values()];
}

const CHAT_SENT = 150;

function broadcast(campaignId: string) {
  const c = store.get(campaignId);
  if (!c) return;
  const who = online(campaignId);
  const memo: Memo = new Map();
  for (const [, s] of io.of('/').sockets) {
    const d = s.data as SocketData;
    if (d.campaignId !== campaignId) continue;
    const view = viewFor(c, d.actor, who);
    // Solo viajan los últimos mensajes del chat; el resto queda guardado en el servidor
    if (view.chat.length > CHAT_SENT) view.chat = view.chat.slice(-CHAT_SENT);
    const out = d.actor.isGm ? { ...view, ...historyOf(campaignId), pinned: store.pinned(campaignId), hasRecovery: store.hasRecovery(campaignId), demo: store.isDemo(campaignId) } : { ...view, hasPin: store.hasPin(campaignId, d.actor.name) };
    const next = d.sent ? d.sent.next(out, memo) : { full: true as const, seq: 0 };
    if (next && 'full' in next) s.emit('state', out, next.seq);
    else if (next) s.emit('patch', next.patch);
  }
}

function emitDice(campaignId: string, m: ChatMessage) {
  const r = m.roll!;
  const dice: DiceEvent['dice'] = [];
  for (const t of r.terms) {
    const sides = /d(\d+|%)/.exec(t.expr)?.[1];
    const n = sides === '%' ? 100 : Number(sides);
    const kept = [...t.kept];
    for (const v of t.rolls) {
      const k = kept.indexOf(v);
      if (k >= 0) kept.splice(k, 1);
      if (dice.length < 12) dice.push({ sides: n, value: v, dropped: k < 0 });
    }
  }
  const full: DiceEvent = { id: m.id, by: m.author, isGm: m.isGm, public: !m.whisper, dice, total: r.total, label: m.label ?? '', crit: r.crit ?? null, skin: m.skin ?? 'marfil' };
  for (const [, s] of io.of('/').sockets) {
    const d = s.data as SocketData;
    if (d.campaignId !== campaignId) continue;
    const mine = d.actor.name.toLowerCase() === m.author.toLowerCase();
    // Las privadas solo se ven (sin dados en el mapa) por quien tira y el DM; el resto solo oye el ruido
    if (!m.whisper) s.emit('dice', full);
    else if (mine || d.actor.isGm) s.emit('dice', { ...full, public: false });
    else s.emit('dice', { id: m.id, by: m.author, isGm: m.isGm, public: false, dice: [], total: null, label: '', crit: null, skin: 'marfil' } satisfies DiceEvent);
  }
}

/** Efecto de un conjuro en el mapa; si es privado, solo lo ven quien lo lanza y el DM. */
function emitFx(campaignId: string, m: ChatMessage) {
  for (const [, s] of io.of('/').sockets) {
    const d = s.data as SocketData;
    if (d.campaignId !== campaignId) continue;
    if (!m.whisper || d.actor.isGm || d.actor.name.toLowerCase() === m.to?.toLowerCase()) s.emit('fx', { ...m.fx, id: m.id });
  }
}

/** Números y estados que flotan sobre las fichas. Los secretos, solo para el DM y quien actuó. */
function emitPops(campaignId: string, by: Actor) {
  const pops = takePops().slice(0, 40);
  if (!pops.length) return;
  for (const [, s] of io.of('/').sockets) {
    const d = s.data as SocketData;
    if (d.campaignId !== campaignId) continue;
    const mine = pops.filter((p) => !p.secret || d.actor.isGm || d.actor.name === by.name);
    if (mine.length) s.emit('pops', mine.map(({ id, text, kind }) => ({ id, text, kind })));
  }
}

/** Aplica una acción, la guarda, avisa a todos y devuelve lo que pasó en texto. */
function perform(campaignId: string, action: Action, actor: Actor): string[] {
  const c = store.get(campaignId)!;
  const lastId = c.chat[c.chat.length - 1]?.id;
  const commit = remember(c, action, actor.name);
  const paused = c.pending;
  try {
    if (!applyAction(c, action, actor, cryptoRng)) return [];
  } catch (e) {
    // Si la acción en pausa ya no se puede retomar, que nadie se quede esperando
    if (paused && !c.pending) broadcast(campaignId);
    throw e;
  }
  const wait = c.pending && c.pending !== paused ? c.pending : null;
  if (!wait) commit();
  store.touch(campaignId);
  broadcast(campaignId);
  hurry(campaignId);
  if (wait) return [`⏳ Esperando la reacción de ${wait.owner && !wait.hidden ? wait.name : 'una criatura del DM'}…`];
  // Avisa de las tiradas nuevas: todos oyen los dados; solo las públicas muestran el resultado
  const from = lastId ? c.chat.findIndex((m) => m.id === lastId) + 1 : 0;
  for (const m of c.chat.slice(from)) {
    if (m.roll) emitDice(campaignId, m);
    if (m.fx) emitFx(campaignId, m);
  }
  emitPops(campaignId, actor);
  // Lo que pasó, para mostrarlo junto a la barra de acciones de quien actuó
  const said = c.chat.slice(from).filter((m) => m.system && m.text).map((m) => m.text);
  if (action.type === 'reaction/answer' && paused) {
    const a = paused.action;
    const who = 'tokenId' in a && a.tokenId ? a.tokenId : 'characterId' in a ? a.characterId : '';
    for (const [, s] of io.of('/').sockets) {
      const d = s.data as SocketData;
      if (d.campaignId === campaignId && d.actor.isGm === paused.actor.isGm && d.actor.name === paused.actor.name) s.emit('said', { who, lines: said });
    }
  }
  return said;
}

// Si nadie contesta a tiempo, la reacción se da por no usada y la partida sigue
const timers = new Map<string, { id: string; timer: NodeJS.Timeout }>();
function hurry(campaignId: string) {
  const p = store.get(campaignId)?.pending;
  const old = timers.get(campaignId);
  if (old?.id === p?.id) return;
  if (old) clearTimeout(old.timer);
  timers.delete(campaignId);
  if (!p) return;
  const timer = setTimeout(() => {
    timers.delete(campaignId);
    if (store.get(campaignId)?.pending?.id !== p.id) return;
    try {
      perform(campaignId, { type: 'reaction/answer', id: p.id, option: null }, { name: 'DM', isGm: true });
    } catch (e) {
      if (!(e instanceof ActionError)) console.error('Reacción sin contestar:', e);
    }
  }, p.seconds * 1000);
  timer.unref();
  timers.set(campaignId, { id: p.id, timer });
}

io.use((socket, next) => {
  const { campaignId, name, gmKey, pin, previewKey, patches } = socket.handshake.auth ?? {};
  const c = typeof campaignId === 'string' ? store.get(campaignId) : undefined;
  if (!c) return next(new Error('Campaña no encontrada'));
  const isGm = store.checkGmKey(c.id, gmKey);
  const cleanName = String(name ?? '').trim().slice(0, 32) || (isGm ? 'Dungeon Master' : '');
  if (!cleanName) return next(new Error('Falta tu nombre'));
  // Un jugador con PIN solo entra con su PIN (el DM puede abrir su vista con la clave de DM)
  if (!isGm && !store.checkPin(c.id, cleanName, pin) && !store.checkGmKey(c.id, previewKey)) {
    const err = new Error(pin ? 'PIN incorrecto' : `${cleanName} tiene PIN: escríbelo para entrar`) as Error & { data?: unknown };
    err.data = { pin: true };
    return next(err);
  }
  (socket.data as SocketData) = { campaignId: c.id, actor: { name: cleanName, isGm }, ...(patches === 1 && { sent: new Sent() }) };
  next();
});

// Cada conexión puede mandar hasta 120 acciones y 20 señales cada 10 segundos
const actionLimit = new RateLimit(120, 10_000);
const pingLimit = new RateLimit(20, 10_000);

io.on('connection', (socket: Socket) => {
  const { campaignId, actor } = socket.data as SocketData;
  socket.join(campaignId);
  broadcast(campaignId);
  hurry(campaignId);

  socket.on('action', (action: Action, ack?: (r: { ok: boolean; error?: string; said?: string[] }) => void) => {
    const c = store.get(campaignId);
    if (!c) return ack?.({ ok: false, error: 'Campaña no encontrada' });
    if (!actionLimit.take(socket.id)) return ack?.({ ok: false, error: 'Demasiadas acciones seguidas: espera un momento' });
    try {
      if (!action || typeof action !== 'object' || typeof action.type !== 'string') throw new ActionError('Acción inválida');
      if (action.type === 'history/undo' || action.type === 'history/redo') {
        if (!actor.isGm) throw new ActionError('Solo el Dungeon Master puede hacer eso');
        const what = travel(c, action.type === 'history/undo' ? 'undo' : 'redo');
        if (!what) throw new ActionError(action.type === 'history/undo' ? 'No hay nada que deshacer' : 'No hay nada que rehacer');
        store.touch(campaignId);
        broadcast(campaignId);
        return ack?.({ ok: true, said: [`${action.type === 'history/undo' ? 'Deshecho' : 'Rehecho'}: ${what}`] });
      }
      const said = perform(campaignId, action, actor);
      ack?.({ ok: true, said });
    } catch (e) {
      const msg = e instanceof ActionError ? e.message : 'Error interno';
      if (!(e instanceof ActionError)) console.error(e);
      ack?.({ ok: false, error: msg });
    }
  });

  // PIN del propio jugador (o quitarlo); el DM puede quitar el de cualquiera
  socket.on('set-pin', (pin: unknown, ack?: (r: { ok: boolean; error?: string }) => void) => {
    if (actor.isGm) return ack?.({ ok: false, error: 'El DM ya entra con su clave' });
    if (pin !== null && (typeof pin !== 'string' || !/^\S{4,32}$/.test(pin))) return ack?.({ ok: false, error: 'El PIN debe tener entre 4 y 32 caracteres, sin espacios' });
    store.setPin(campaignId, actor.name, pin);
    broadcast(campaignId);
    ack?.({ ok: true });
  });
  socket.on('clear-pin', (name: unknown, ack?: (r: { ok: boolean; error?: string }) => void) => {
    if (!actor.isGm || typeof name !== 'string') return ack?.({ ok: false, error: 'Solo el DM puede quitar PIN ajenos' });
    store.setPin(campaignId, name, null);
    broadcast(campaignId);
    ack?.({ ok: true });
  });

  socket.on('ping-map', (p: Ping) => {
    if (!pingLimit.take(socket.id)) return;
    if (typeof p?.x !== 'number' || typeof p?.y !== 'number') return;
    io.to(campaignId).emit('ping-map', { x: p.x, y: p.y, by: actor.name, color: String(p.color ?? '#e0a84f').slice(0, 20) });
  });

  // La web notó que le falta un cambio: se le manda todo de nuevo
  socket.on('resync', () => {
    if (!actionLimit.take(socket.id)) return;
    (socket.data as SocketData).sent?.reset();
    broadcast(campaignId);
  });

  socket.on('disconnect', () => broadcast(campaignId));
});

// En desarrollo, al recargarse, el proceso anterior puede tardar un instante en soltar el puerto
let retries = 0;
server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE' && !PROD && retries++ < 20) {
    setTimeout(() => server.listen(PORT), 250);
    return;
  }
  throw err;
});
server.listen(PORT, () => {
  console.log(`ForjaMesa escuchando en http://localhost:${PORT}${PROD ? '' : ' (API; la web corre en http://localhost:5173)'}`);
  keepAwake(process.env.RENDER_EXTERNAL_URL, process.env.KEEP_AWAKE_HOURS ?? '16-2');
});

const shutdown = () => {
  store.flushAll();
  void drainDb().finally(() => process.exit(0));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
