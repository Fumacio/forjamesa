import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RateLimit } from './limits.ts';

test('el límite corta al pasarse y vuelve a dejar pasar tras la ventana', async () => {
  const l = new RateLimit(3, 50);
  assert.deepEqual([1, 2, 3, 4].map(() => l.take('a')), [true, true, true, false]);
  assert.equal(l.take('b'), true, 'cada clave cuenta por separado');
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(l.take('a'), true);
});
