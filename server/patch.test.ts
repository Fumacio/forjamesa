import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyPatch } from '../shared/patch.ts';
import { Sent } from './patch.ts';

const wire = <T>(v: T): T => JSON.parse(JSON.stringify(v));

test('los cambios reconstruyen el mismo estado y conservan lo que no cambió', () => {
  const sent = new Sent();
  // Generador con semilla: el recorrido es siempre el mismo
  let r = 7;
  const rnd = (n: number) => (r = (r * 16807) % 2147483647) % n;
  let n = 0;
  const token = () => ({ id: `t${n++}`, x: rnd(20), hp: rnd(50), tags: [rnd(3)] });
  const s: Record<string, any> = { name: 'Mesa', tokens: [token(), token()], chat: [], online: [{ name: 'DM' }], map: { cols: 10, tiles: {}, walls: [] } };
  let client: Record<string, any> | null = null;
  for (let i = 0; i < 600; i++) {
    const op = rnd(12);
    if (op === 0) s.tokens.push(token());
    else if (op === 1 && s.tokens.length) s.tokens.splice(rnd(s.tokens.length), 1);
    else if (op === 2 && s.tokens.length) s.tokens[rnd(s.tokens.length)].x = rnd(20);
    else if (op === 3) s.tokens.reverse();
    else if (op === 4) s.map.tiles = { ...s.map.tiles, [`${rnd(5)},1`]: 'pasto' };
    else if (op === 5) s.map.walls = rnd(2) ? [{ id: `w${n++}`, door: false }] : [];
    else if (op === 6) s.extra = rnd(2) ? { a: rnd(9) } : undefined;
    else if (op === 7) s.tokens = [];
    else if (op === 8) s.map.light = rnd(2) ? 'dia' : undefined;
    else {
      s.chat.push({ id: `m${n++}`, text: `hola ${i}` });
      if (s.chat.length > 30) s.chat = s.chat.slice(-30);
    }
    const out = sent.next(s, new Map());
    if (!out) continue;
    if ('full' in out) client = wire(s);
    else {
      const before: Record<string, any> = client!;
      client = applyPatch(before, wire(out.patch));
      assert.ok(client);
      const p = out.patch;
      for (const k of Object.keys(client)) if (!(k in (p.set ?? {})) && !(k in (p.lists ?? {})) && !(k in (p.in ?? {}))) assert.equal(client[k], before[k]);
    }
    assert.deepEqual(client, wire(s));
  }
});

test('mover una ficha manda solo esa ficha; un mensaje nuevo, solo el mensaje', () => {
  const s = { tokens: Array.from({ length: 40 }, (_, i) => ({ id: `t${i}`, x: 0 })), chat: Array.from({ length: 150 }, (_, i) => ({ id: `m${i}` })) };
  const sent = new Sent();
  sent.next(s, new Map());
  s.tokens[3].x = 5;
  assert.deepEqual(sent.next(s, new Map()), { patch: { seq: 1, lists: { tokens: { items: [{ id: 't3', x: 5 }] } } } });
  s.chat = [...s.chat.slice(1), { id: 'nuevo' }];
  assert.deepEqual(sent.next(s, new Map()), { patch: { seq: 2, lists: { chat: { cut: 1, items: [{ id: 'nuevo' }] } } } });
  assert.equal(sent.next(s, new Map()), null);
});

test('si los cambios no encajan, avisa para pedir el estado entero', () => {
  assert.equal(applyPatch({ a: 1 }, { lists: { tokens: { items: [] } } }), null);
  assert.equal(applyPatch({ tokens: [{ id: 'a' }] }, { lists: { tokens: { ids: ['a', 'b'], items: [] } } }), null);
});
