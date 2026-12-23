import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { Tail } from '../src/tail.mjs';

function createTail(t, initialContent = '') {
  const directory = mkdtempSync(join(tmpdir(), 'tail-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));

  const filename = join(directory, 'events.jsonl');
  writeFileSync(filename, initialContent, 'utf8');
  return { filename, tail: new Tail(filename) };
}

test('returns only newly appended complete JSON lines', (t) => {
  const { filename, tail } = createTail(t, '{"id":1,"text":"a"}\n');

  assert.deepEqual(tail.read(), [{ id: 1, text: 'a' }]);
  assert.deepEqual(tail.read(), []);

  appendFileSync(filename, '{"id":2', 'utf8');
  assert.deepEqual(tail.read(), []);

  appendFileSync(filename, ',"ok":true}\n', 'utf8');
  assert.deepEqual(tail.read(), [{ id: 2, ok: true }]);
  assert.deepEqual(tail.read(), []);
});

test('skips corrupt lines without losing later valid lines', (t) => {
  const { filename, tail } = createTail(
    t,
    '{"broken"\n{"id":1}\nnot-json\n{"id":2}\n',
  );

  assert.deepEqual(tail.read(), [{ id: 1 }, { id: 2 }]);

  appendFileSync(filename, '{oops}\n{"id":3}\n', 'utf8');
  assert.deepEqual(tail.read(), [{ id: 3 }]);
});

test('returns empty results when nothing was appended and still reads later appends', (t) => {
  const { filename, tail } = createTail(t, '{"id":1}\n');

  assert.deepEqual(tail.read(), [{ id: 1 }]);
  assert.deepEqual(tail.read(), []);
  assert.deepEqual(tail.read(), []);

  appendFileSync(filename, '{"id":2}\n', 'utf8');
  assert.deepEqual(tail.read(), [{ id: 2 }]);
  assert.deepEqual(tail.read(), []);
});

test('restarts from the beginning when the file is truncated', (t) => {
  const { filename, tail } = createTail(
    t,
    '{"id":1,"payload":"longer-than-next-record"}\n{"id":2}\n',
  );

  assert.deepEqual(tail.read(), [
    { id: 1, payload: 'longer-than-next-record' },
    { id: 2 },
  ]);
  assert.deepEqual(tail.read(), []);

  writeFileSync(filename, '{"id":3}\n', 'utf8');
  assert.deepEqual(tail.read(), [{ id: 3 }]);
  assert.deepEqual(tail.read(), []);
});
