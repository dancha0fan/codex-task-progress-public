import assert from 'node:assert/strict';
import test from 'node:test';

import { summarize } from '../src/summary.mjs';

const SECRET_COMMAND = 'command-secret-7f3a';
const SECRET_ARGUMENT = 'test-arg';

function rolloutEvent(type, payload = {}) {
  return {
    timestamp: '2026-12-19T08:00:00.000Z',
    type: 'event_msg',
    payload: {
      type,
      ...payload,
    },
  };
}

function assertShortChineseSummary(summary) {
  assert.equal(typeof summary, 'string');
  assert.ok(summary.length > 0);
  assert.ok(summary.length <= 24);
  assert.match(summary, /\p{Script=Han}/u);
  assert.doesNotMatch(summary, /[\r\n]/);
}

test('summarizes task_started rollout events in short Chinese', () => {
  const summary = summarize(
    rolloutEvent('task_started', {
      turn_id: `turn-${SECRET_ARGUMENT}`,
      model_context_window: 258400,
    }),
  );

  assertShortChineseSummary(summary);
  assert.equal(summary.includes(SECRET_ARGUMENT), false);
});

test('summarizes task_complete rollout events without private text', () => {
  const summary = summarize(
    rolloutEvent('task_complete', {
      turn_id: `turn-${SECRET_ARGUMENT}`,
      last_agent_message: `私有内容 ${SECRET_COMMAND}`,
    }),
  );

  assertShortChineseSummary(summary);
  assert.equal(summary.includes(SECRET_COMMAND), false);
  assert.equal(summary.includes(SECRET_ARGUMENT), false);
});

test('summarizes exec_command rollout events without command or tool arguments', () => {
  const summary = summarize(
    rolloutEvent('exec_command', {
      call_id: `call-${SECRET_ARGUMENT}`,
      name: 'exec_command',
      command: ['pwsh', '-NoProfile', '-Command', `Write-Output ${SECRET_COMMAND}`],
      cmd: `Write-Output ${SECRET_COMMAND}`,
      args: { secret: SECRET_ARGUMENT },
      arguments: JSON.stringify({ command: SECRET_COMMAND, cwd: SECRET_ARGUMENT }),
      tool_input: { command: SECRET_COMMAND },
      cwd: `C:\\work\\${SECRET_ARGUMENT}`,
      stdout: SECRET_COMMAND,
      stderr: SECRET_ARGUMENT,
    }),
  );

  assertShortChineseSummary(summary);
  for (const value of [
    SECRET_COMMAND,
    SECRET_ARGUMENT,
    'pwsh',
    'Write-Output',
    'exec_command',
  ]) {
    assert.equal(summary.includes(value), false);
  }
});

test('keeps known event summaries distinct and returns null for unknown events', () => {
  const started = summarize(rolloutEvent('task_started'));
  const completed = summarize(rolloutEvent('task_complete'));
  const executed = summarize(rolloutEvent('exec_command'));

  assert.equal(new Set([started, completed, executed]).size, 3);
  assert.equal(
    summarize(
      rolloutEvent('unknown_event', {
        command: SECRET_COMMAND,
        arguments: { secret: SECRET_ARGUMENT },
      }),
    ),
    null,
  );
});

test('a finished tool item is not a completed turn',()=>{
  assert.equal(summarize({type:'response_item',payload:{type:'message',status:'completed'}}), null)
  assert.equal(summarize({type:'response_item',payload:{type:'function_call_output',status:'completed'}}),'正在处理工具结果')
})
