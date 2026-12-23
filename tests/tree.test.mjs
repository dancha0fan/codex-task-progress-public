import assert from 'node:assert/strict';
import test from 'node:test';

import { descendants } from '../src/tree.mjs';

test('returns only descendants of the root in parent-before-child order', () => {
  const root = { id: 'root', parentId: 'parent', name: 'Root' };
  const first = { id: 'first', parentId: 'root', name: 'First' };
  const firstChild = { id: 'first-child', parentId: 'first', name: 'First child' };
  const second = { id: 'second', parentId: 'root', name: 'Second' };
  const secondChild = { id: 'second-child', parentId: 'second', name: 'Second child' };
  const uncle = { id: 'uncle', parentId: 'parent', name: 'Uncle' };
  const outside = { id: 'outside', parentId: 'uncle', name: 'Outside' };

  const result = descendants('root', [
    outside,
    secondChild,
    root,
    second,
    uncle,
    firstChild,
    first,
  ]);

  assert.deepEqual(result, [second, secondChild, first, firstChild]);
});

test('keeps sibling order stable while descendants appear after their parents', () => {
  const agents = [
    { id: 'root', parentId: null, name: 'Root' },
    { id: 'alpha', parentId: 'root', name: 'Alpha' },
    { id: 'beta', parentId: 'root', name: 'Beta' },
    { id: 'gamma', parentId: 'root', name: 'Gamma' },
    { id: 'alpha-child', parentId: 'alpha', name: 'Alpha child' },
    { id: 'beta-child', parentId: 'beta', name: 'Beta child' },
  ];

  assert.deepEqual(
    descendants('root', agents).map(({ name }) => name),
    ['Alpha', 'Alpha child', 'Beta', 'Beta child', 'Gamma'],
  );
});

test('stops at a cycle that leads back to the root', { timeout: 1000 }, () => {
  const root = { id: 'root', parentId: 'child', name: 'Root' };
  const child = { id: 'child', parentId: 'root', name: 'Child' };
  const grandchild = { id: 'grandchild', parentId: 'child', name: 'Grandchild' };

  assert.deepEqual(descendants('root', [grandchild, root, child]), [
    child,
    grandchild,
  ]);
});

test('returns each agent at most once when ids are duplicated', { timeout: 1000 }, () => {
  const root = { id: 'root', parentId: null, name: 'Root' };
  const child = { id: 'child', parentId: 'root', name: 'Child' };
  const grandchild = { id: 'grandchild', parentId: 'child', name: 'Grandchild' };
  const duplicateChild = { id: 'child', parentId: 'grandchild', name: 'Duplicate child' };

  assert.deepEqual(descendants('root', [root, child, grandchild, duplicateChild]), [
    child,
    grandchild,
  ]);
});
