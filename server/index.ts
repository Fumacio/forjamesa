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
import { applyAction, newCampaign, viewFor, ActionError, type Actor } from './reducer.ts';
import type { Action, CampaignSummary, ChatMessage, DiceEvent, Ping } from '../shared/types.ts';
import type { Rng } from '../shared/dice.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = process.env.DATA_DIR ?? path.join(ROOT, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const PROD = process.env.NODE_ENV === 'production';
// En producción se usa PORT (lo fijan los hostings); en desarrollo, API_PORT para no chocar con Vite.
const PORT = Number((PROD ? process.env.PORT : process.env.API_PORT) ?? 3001);

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const store = new Store(DATA_DIR);
const cryptoRng: Rng = (sides) => crypto.randomInt(1, sides + 1);

const app = express();
app.use(express.json({ limit: '200kb' }));

const summary = (id: string): CampaignSummary | null => {
  const c = store.get(id);
  return c
    ? { id: c.id, name: c.name, description: c.description, joinCode: c.joinCode, updatedAt: c.updatedAt, characters: c.characters.length }
    : null;
};

app.post('/api/campaigns', (req, res) => {
  const { name = '', description = '' } = req.body ?? {};
  const c = newCampaign(String(name), String(description));
  const gmKey = store.create(c);
  res.json({ id: c.id, gmKey, joinCode: c.joinCode });
});

app.get('/api/campaigns', (req, res) => {
  const ids = String(req.query.ids ?? '').split(',').filter(Boolean).slice(0, 50);
  res.json(ids.map(summary).filter(Boolean));
});

app.post('/api/join', (req, res) => {
  const c = store.byJoinCode(String(req.body?.code ?? ''));
  if (!c) return res.status(404).json({ error: 'No existe ninguna campaña con ese código' });
  res.json(summary(c.id));
});

app.delete('/api/campaigns/:id', (req, res) => {
  if (!store.checkGmKey(req.params.id, req.get('x-gm-key'))) return res.status(403).json({ error: 'Clave de DM incorrecta' });
  io.to(req.params.id).emit('kicked', 'La campaña fue eliminada');
  store.delete(req.params.id);
  res.json({ ok: true });
});

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) => cb(null, `${nanoid(12)}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, /^image\/(png|jpe?g|webp|gif)$/.test(file.mimetype)),
});

app.post('/api/campaigns/:id/upload', (req, res, next) => {
  const c = store.get(req.params.id);
  if (!c) return res.status(404).json({ error: 'Campaña no encontrada' });
  // Cualquier participante puede subir retratos; el DM además mapas.
  next();
}, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Sube una imagen PNG, JPG, WEBP o GIF (máx. 15 MB)' });
  res.json({ url: `/uploads/${req.file.filename}` });
});

app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d', immutable: true }));

if (PROD) {
  const dist = path.join(ROOT, 'dist');
  app.use(express.static(dist));
  app.get(/^(?!\/(api|uploads|socket\.io)\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 1e6 });

interface SocketData {
  campaignId: string;
  actor: Actor;
}

function online(campaignId: string): Actor[] {
  const seen = new Map<string, Actor>();
  for (const [, s] of io.of('/').sockets) {
    const d = s.data as SocketData;
    if (d.campaignId === campaignId) seen.set(`${d.actor.name}|${d.actor.isGm}`, d.actor);
  }
  return [...seen.values()];
}

function broadcast(campaignId: string) {
  const c = store.get(campaignId);
  if (!c) return;
  const who = online(campaignId);
  for (const [, s] of io.of('/').sockets) {
    const d = s.data as SocketData;
    if (d.campaignId === campaignId) s.emit('state', viewFor(c, d.actor, who));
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

io.use((socket, next) => {
  const { campaignId, name, gmKey } = socket.handshake.auth ?? {};
  const c = typeof campaignId === 'string' ? store.get(campaignId) : undefined;
  if (!c) return next(new Error('Campaña no encontrada'));
  const isGm = store.checkGmKey(c.id, gmKey);
  const cleanName = String(name ?? '').trim().slice(0, 32) || (isGm ? 'Dungeon Master' : '');
  if (!cleanName) return next(new Error('Falta tu nombre'));
  (socket.data as SocketData) = { campaignId: c.id, actor: { name: cleanName, isGm } };
  next();
});

io.on('connection', (socket: Socket) => {
  const { campaignId, actor } = socket.data as SocketData;
  socket.join(campaignId);
  broadcast(campaignId);

  socket.on('action', (action: Action, ack?: (r: { ok: boolean; error?: string }) => void) => {
    const c = store.get(campaignId);
    if (!c) return ack?.({ ok: false, error: 'Campaña no encontrada' });
    try {
      if (!action || typeof action !== 'object' || typeof action.type !== 'string') throw new ActionError('Acción inválida');
      const lastId = c.chat[c.chat.length - 1]?.id;
      if (applyAction(c, action, actor, cryptoRng)) {
        store.touch(campaignId);
        broadcast(campaignId);
        // Avisa de las tiradas nuevas: todos oyen los dados; solo las públicas muestran el resultado
        const from = lastId ? c.chat.findIndex((m) => m.id === lastId) + 1 : 0;
        for (const m of c.chat.slice(from)) if (m.roll) emitDice(campaignId, m);
      }
      ack?.({ ok: true });
    } catch (e) {
      const msg = e instanceof ActionError ? e.message : 'Error interno';
      if (!(e instanceof ActionError)) console.error(e);
      ack?.({ ok: false, error: msg });
    }
  });

  socket.on('ping-map', (p: Ping) => {
    if (typeof p?.x !== 'number' || typeof p?.y !== 'number') return;
    io.to(campaignId).emit('ping-map', { x: p.x, y: p.y, by: actor.name, color: String(p.color ?? '#e0a84f').slice(0, 20) });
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
});

const shutdown = () => {
  store.flushAll();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
