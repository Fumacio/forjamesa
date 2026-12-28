// Prueba de punta a punta: levanta el servidor de verdad y juega con dos conexiones (DM y jugador).
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { io, type Socket } from 'socket.io-client';
import { applyPatch, type Patch } from '../shared/patch.ts';
import type { CampaignView } from '../shared/types.ts';

const PORT = 3700 + Math.floor(Math.random() * 200);
const URL = `http://localhost:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'forjamesa-e2e-'));
let server: ChildProcess;
const sockets: Socket[] = [];

before(async () => {
  server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
    env: { ...process.env, NODE_ENV: 'production', PORT: String(PORT), DATA_DIR: DATA, DATABASE_URL: '' },
    stdio: 'ignore',
  });
  for (let i = 0; i < 100; i++) {
    if (await fetch(`${URL}/api/health`).then((r) => r.ok, () => false)) return;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('El servidor no arrancó');
});

after(() => {
  for (const s of sockets) s.close();
  server.kill();
  fs.rmSync(DATA, { recursive: true, force: true });
});

/** Conecta y espera el primer estado, o el error de conexión. */
function join(auth: Record<string, unknown>): Promise<{ s: Socket; view: CampaignView }> {
  return new Promise((resolve, reject) => {
    const s = io(URL, { auth, transports: ['websocket'], reconnection: false });
    sockets.push(s);
    s.once('state', (view: CampaignView) => resolve({ s, view }));
    s.once('connect_error', (e: Error & { data?: unknown }) => reject(Object.assign(e, { data: e.data })));
  });
}

const call = <T>(s: Socket, event: string, ...args: unknown[]) => s.timeout(5000).emitWithAck(event, ...args) as Promise<T>;

test('la demo abre un combate propio, editable y sin guardarse en disco', async () => {
  const open = async () => (await fetch(`${URL}/api/demo`, { method: 'POST' })).json() as Promise<{ id: string; gmKey: string }>;
  const [a, b] = await Promise.all([open(), open()]);
  assert.notEqual(a.id, b.id);

  const mine = await join({ campaignId: a.id, gmKey: a.gmKey });
  const farmo = mine.view.tokens.find((t) => t.name === 'Farmo')!;
  assert.equal(mine.view.characters.length, 9);
  assert.equal(mine.view.combat.active, true);
  assert.equal(mine.view.combat.turnTokenId, farmo.id);
  // Nadie empieza encima de otro ni fuera del mapa
  const cells = mine.view.tokens.filter((t) => t.kind !== 'object').flatMap((t) => Array.from({ length: t.size * t.size }, (_, i) => `${t.x + (i % t.size)},${t.y + Math.floor(i / t.size)}`));
  assert.equal(new Set(cells).size, cells.length);
  for (const c of mine.view.characters) assert.ok(fs.existsSync(path.join('public', c.imageUrl)), c.imageUrl);

  // Lo que pasa en una demo no toca la otra
  assert.equal((await call<{ ok: boolean }>(mine.s, 'action', { type: 'token/damage', id: farmo.id, amount: 5 })).ok, true);
  const other = await join({ campaignId: b.id, gmKey: b.gmKey });
  assert.equal(other.view.tokens.find((t) => t.name === 'Farmo')!.hp, 60);
  await new Promise((r) => setTimeout(r, 700));
  assert.deepEqual(fs.readdirSync(path.join(DATA, 'campaigns')).filter((f) => f.includes(a.id) || f.includes(b.id)), []);
});

test('con «patches» solo viajan los cambios y se llega al mismo estado', async () => {
  const { id, gmKey } = (await (await fetch(`${URL}/api/demo`, { method: 'POST' })).json()) as { id: string; gmKey: string };
  const full = await join({ campaignId: id, gmKey });
  const lean = await join({ campaignId: id, gmKey, patches: 1 });
  let whole = full.view;
  let mine: CampaignView | null = lean.view;
  let seq = 0;
  let bytes = 0;
  let resent = 0;
  full.s.on('state', (v: CampaignView) => (whole = v));
  lean.s.on('state', (v: CampaignView) => ((mine = v), resent++));
  lean.s.on('patch', (p: Patch) => {
    assert.equal(p.seq, ++seq);
    bytes += JSON.stringify(p).length;
    mine = applyPatch(mine!, p);
  });
  const run = async (a: object) => assert.equal((await call<{ ok: boolean }>(lean.s, 'action', a)).ok, true);
  const farmo = whole.tokens.find((t) => t.name === 'Farmo')!;
  await run({ type: 'token/damage', id: farmo.id, amount: 5 });
  await run({ type: 'chat/roll', expression: '1d20+3', label: 'Prueba' });
  await run({ type: 'combat/next' });
  await run({ type: 'token/remove', id: whole.tokens.at(-1)!.id });
  await run({ type: 'history/undo' });
  await new Promise((r) => setTimeout(r, 200));
  assert.deepEqual(mine, whole);
  assert.equal(resent, 0);
  assert.ok(bytes < JSON.stringify(whole).length / 3, `${bytes} bytes en cambios`);
  // Si a la web le falta algo, pide todo de nuevo
  lean.s.emit('resync');
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(resent, 1);
  console.log(`estado ${JSON.stringify(whole).length} bytes, 5 acciones ${bytes} bytes`);
});

test('DM y jugador comparten la mesa en tiempo real, y el PIN protege al jugador', async () => {
  const { id, gmKey } = await (await fetch(`${URL}/api/campaigns`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'E2E' }) })).json();

  const dm = await join({ campaignId: id, gmKey });
  assert.equal(dm.view.me.isGm, true);
  const ana = await join({ campaignId: id, name: 'Ana' });
  assert.equal(ana.view.me.isGm, false);

  // El mensaje de Ana le llega al DM
  const heard = new Promise<CampaignView>((resolve) => dm.s.on('state', (v: CampaignView) => v.chat.some((m) => m.text === 'hola mesa') && resolve(v)));
  assert.deepEqual(await call(ana.s, 'action', { type: 'chat/send', text: 'hola mesa' }), { ok: true, said: [] });
  await heard;

  // Ana pone PIN: sin él (o con otro) nadie entra como Ana; con él, sí
  assert.equal((await call<{ ok: boolean }>(ana.s, 'set-pin', 'secreto1')).ok, true);
  await assert.rejects(join({ campaignId: id, name: 'ana' }), (e: Error & { data?: { pin?: boolean } }) => e.data?.pin === true);
  await assert.rejects(join({ campaignId: id, name: 'Ana', pin: 'otro123' }), /PIN incorrecto/);
  assert.equal((await join({ campaignId: id, name: 'Ana', pin: 'secreto1' })).view.hasPin, true);
  // El DM ve la vista de Ana con su clave, y puede quitarle el PIN si lo olvidó
  await join({ campaignId: id, name: 'Ana', previewKey: gmKey });
  assert.equal((await call<{ ok: boolean }>(dm.s, 'clear-pin', 'Ana')).ok, true);
  assert.equal((await join({ campaignId: id, name: 'Ana' })).view.hasPin, false);

  // Un jugador no puede quitar PIN ajenos
  assert.equal((await call<{ ok: boolean }>(ana.s, 'clear-pin', 'Ana')).ok, false);
});

test('recuperar el acceso de DM con un código', async () => {
  const post = (path: string, body: object = {}, key = '') =>
    fetch(`${URL}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-gm-key': key }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, body: (await r.json()) as Record<string, string> }));
  const { id, gmKey } = (await post('/api/campaigns', { name: 'Perdida' })).body;
  assert.equal((await post(`/api/campaigns/${id}/recovery`, {}, 'otra')).status, 403);
  const { code } = (await post(`/api/campaigns/${id}/recovery`, {}, gmKey)).body;
  assert.match(code, /^FORJA(-[2-9A-Z]{4}){3}$/);
  assert.ok(!fs.readFileSync(path.join(DATA, 'campaigns', `${id}.json`), 'utf8').includes(code.slice(6).replace(/-/g, '')), 'el código no se guarda');

  assert.equal((await post('/api/recover', { code: 'FORJA-2222-2222-2222' })).status, 404);
  // Sirve aunque se escriba en minúsculas, con espacios o sin el prefijo
  const back = (await post('/api/recover', { code: ` ${code.slice(6).toLowerCase().replace(/-/g, ' ')} ` })).body;
  assert.equal(back.id, id);
  assert.notEqual(back.gmKey, gmKey);
  for (const key of [gmKey, back.gmKey]) {
    const { view } = await join({ campaignId: id, gmKey: key });
    assert.deepEqual([view.me.isGm, view.hasRecovery, view.demo], [true, true, false]);
  }
  // Un código nuevo anula el anterior
  await post(`/api/campaigns/${id}/recovery`, {}, gmKey);
  assert.equal((await post('/api/recover', { code })).status, 404);

  const demo = (await post('/api/demo')).body;
  assert.equal((await post(`/api/campaigns/${demo.id}/recovery`, {}, demo.gmKey)).status, 400);
});
