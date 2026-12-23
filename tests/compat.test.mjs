import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, mkdirSync, appendFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { Observer } from '../src/session.mjs'

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'progress-compat-'))
  mkdirSync(join(home, 'sessions'))
  const db = new DatabaseSync(join(home, 'state_5.sqlite'))
  db.exec(`CREATE TABLE threads(id TEXT PRIMARY KEY, rollout_path TEXT, agent_nickname TEXT,
    model TEXT, reasoning_effort TEXT, created_at_ms INTEGER);
    CREATE TABLE thread_spawn_edges(parent_thread_id TEXT, child_thread_id TEXT, status TEXT)`)
  const observer = new Observer(home)
  t.after(() => {
    observer.close()
    db.close()
    rmSync(home, { recursive: true, force: true })
  })
  return (metadataId, suffix = "") => {
    const id = randomUUID()
    const path = join(home, 'sessions', id + suffix + '.jsonl')
    db.prepare('INSERT INTO threads VALUES(?,?,NULL,NULL,NULL,0)').run(id, path)
    const send = (payload, type = 'event_msg') =>
      appendFileSync(path, JSON.stringify({ type, payload }) + '\n')
    send({ id: metadataId ?? id }, 'session_meta')
    return {
      read: () => observer.read(id),
      reopen: () => observer.close(),
      event: (type, turn_id) => send({type, turn_id}),
      plan: (turn_id, step, status = 'in_progress') => send({
        type: 'function_call', name: 'update_plan', turn_id,
        arguments: JSON.stringify({ plan: [{ step, status }] }),
      }, 'response_item'),
    }
  }
}

for (const [start, end] of [['task_started','task_complete'], ['turn_started','turn_completed']]) {
  test(start + ' preserves historical steps without counting them', t => {
    const session = fixture(t)()
    session.event(start, 'a')
    session.plan('a', 'first')
    session.event(start, 'a')
    assert.equal(session.read().goal.tasks[0].status, 'running')
    session.event(end, 'a')
    assert.equal(session.read().status, 'completed')
    assert.equal(session.read().goal.tasks[0].status, 'unknown')
    session.event(start, 'b')
    session.plan('a', 'late')
    session.event(end, 'a')
    session.reopen()
    const snapshot = session.read()
    assert.equal(snapshot.status, 'running')
    assert.deepEqual(snapshot.previousPlan, ['first'])
    assert.deepEqual(snapshot.plan, [])
    assert.equal(snapshot.goal.total, 0)
    session.plan('b', 'second', 'completed')
    assert.equal(session.read().previousPlan, undefined)
    assert.equal(session.read().goal.completed, 1)
    session.event(start, 'c')
    assert.deepEqual(session.read().previousPlan, ['second'])
  })
}

test('empty session refreshes independently and mismatched metadata fails closed', t => {
  const create = fixture(t)
  const left = create(), right = create(), invalid = create(randomUUID())
  for (const session of [left, invalid]) {
    session.event('task_started', 'a')
    session.plan('a', 'private-marker')
    session.event('task_started', 'b')
  }
  assert.deepEqual(left.read().previousPlan, ['private-marker'])
  assert.equal(invalid.read().current.recordUnavailable, true)
  assert.doesNotMatch(JSON.stringify(invalid.read()), /private-marker/)
  assert.equal(right.read().goal.total, 0)
  right.event('turn_started', 'a')
  right.plan('a', 'new')
  assert.equal(right.read().goal.tasks[0].name, 'new')
  assert.doesNotMatch(JSON.stringify(right.read()), /private-marker/)
})

test('legacy rollout suffix still requires a matching session header', t => {
  const create = fixture(t)
  const suffix = '_' + randomUUID()
  const session = create(undefined, suffix)
  session.event('turn_started', 'a')
  assert.equal(session.read().current.status, 'running')
  assert.equal(create(randomUUID(), suffix).read().current.recordUnavailable, true)
  assert.equal(create(undefined, '_other').read().current.recordUnavailable, true)
})
