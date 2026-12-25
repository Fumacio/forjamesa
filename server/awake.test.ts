import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { argentinaHour, inHours, keepAwake } from './awake.ts';

test('la franja horaria puede cruzar la medianoche', () => {
  assert.deepEqual([15, 16, 23, 0, 1, 2].map((h) => inHours('16-2', h)), [false, true, true, true, true, false]);
  assert.deepEqual([8, 9, 17, 18].map((h) => inHours('9-18', h)), [false, true, true, false]);
  assert.equal(inHours('0-24', 13), true);
  assert.equal(inHours('no', 13), false);
  assert.equal(argentinaHour(new Date('2026-01-01T02:30:00Z')), 23);
});

test('se avisa a sí mismo solo dentro de la franja', async () => {
  const urls: string[] = [];
  const srv = createServer((req, res) => {
    urls.push(req.url ?? '');
    res.end('{}');
  });
  await new Promise<void>((r) => srv.listen(0, r));
  const base = `http://localhost:${(srv.address() as AddressInfo).port}`;
  keepAwake(base, 'no', 20);
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(urls.length, 0);
  keepAwake(base, '0-24', 20);
  await new Promise((r) => setTimeout(r, 300));
  assert.ok(urls.length > 0);
  assert.equal(urls[0], '/api/health');
  srv.closeAllConnections();
  srv.close();
});
