// Prueba de punta a punta: levanta el servidor de verdad y juega con dos conexiones (DM y jugador).
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { io, type Socket } from 'socket.io-client';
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
