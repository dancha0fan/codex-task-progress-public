import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readPlan, readPlanUpdate } from '../src/plan.mjs';

function eventWithPlan(plan) {
  return {
    type: 'response_item',
    payload: {
      type: 'function_call',
      name: 'update_plan',
      arguments: JSON.stringify({ plan }),
    },
  };
}

function eventWithArguments(argumentsValue) {
  return {
    type: 'response_item',
    payload: {
      type: 'function_call',
      name: 'update_plan',
      arguments: argumentsValue,
    },
  };
}

test('parses a complete update_plan response_item into step and status pairs', () => {
  const event = {
    type: 'response_item',
    id: 'evt_plan_1',
    payload: {
      type: 'function_call',
      name: 'update_plan',
      call_id: 'call_plan_1',
      arguments: JSON.stringify({
        explanation: 'Track implementation progress',
        plan: [
          { step: 'Inspect source', status: 'pending' },
          { step: 'Write tests', status: 'in_progress' },
          { step: 'Run checks', status: 'completed' },
        ],
      }),
    },
  };

  assert.deepEqual(readPlan(event), [
    { step: 'Inspect source', status: 'pending' },
    { step: 'Write tests', status: 'running' },
    { step: 'Run checks', status: 'completed' },
  ]);
});

test('exposes explanation and optional phase from an update_plan call', () => {
  const event = {
    type: 'response_item',
    payload: {
      type: 'function_call',
      name: 'update_plan',
      arguments: JSON.stringify({
        explanation: '同步当前计划',
        plan: [{ step: '实现任务树', status: 'in_progress', phase: '实现' }],
      }),
    },
  };
  assert.deepEqual(readPlanUpdate(event), {
    steps: [{ step: '实现任务树', status: 'running', phase: '实现' }],
    explanation: '同步当前计划',
  });
});

test('maps statuses and falls back to unknown for unrecognized values', () => {
  const result = readPlan(
    eventWithPlan([
      { step: 'Waiting', status: 'pending' },
      { step: 'Active', status: 'in_progress' },
      { step: 'Finished', status: 'completed' },
      { step: 'Unrecognized', status: 'blocked' },
    ]),
  );

  assert.deepEqual(result, [
    { step: 'Waiting', status: 'pending' },
    { step: 'Active', status: 'running' },
    { step: 'Finished', status: 'completed' },
    { step: 'Unrecognized', status: 'unknown' },
  ]);
});

test('accepts an empty plan array', () => {
  assert.deepEqual(readPlan(eventWithPlan([])), []);
});

test('drops invalid entries and normalizes valid steps', () => {
  const result = readPlan(
    eventWithPlan([
      null,
      'not-an-object',
      { step: '   ', status: 'pending' },
      { step: '  first\r\nsecond\t line  ', status: 'in_progress' },
      { step: 'api_key=top-secret-value', status: 'completed' },
      { step: 42, status: 'pending' },
      { step: 'missing status' },
      { step: 'bad status type', status: null },
    ]),
  );

  assert.deepEqual(result, [
    { step: 'first second line', status: 'running' },
    { step: 'api_key=[已隐藏]', status: 'completed' },
  ]);
});

test('caps normalized steps at 160 characters including the ellipsis', () => {
  const result = readPlan(
    eventWithPlan([{ step: 'a'.repeat(170), status: 'pending' }]),
  );

  assert.equal(result.length, 1);
  assert.equal(result[0].step, `${'a'.repeat(159)}…`);
  assert.equal(Array.from(result[0].step).length, 160);
});

test('returns null for unknown or incomplete events', () => {
  const validPayload = {
    type: 'function_call',
    name: 'update_plan',
    arguments: JSON.stringify({ plan: [] }),
  };
  const invalidEvents = [
    undefined,
    null,
    false,
    0,
    'response_item',
    [],
    {},
    { type: 'message', payload: validPayload },
    { type: 'response_item' },
    { type: 'response_item', payload: null },
    { type: 'response_item', payload: [] },
    {
      type: 'response_item',
      payload: { ...validPayload, type: 'function_call_output' },
    },
    {
      type: 'response_item',
      payload: { ...validPayload, name: 'other_tool' },
    },
    {
      type: 'response_item',
      payload: { type: 'function_call', name: 'update_plan' },
    },
    {
      type: 'response_item',
      payload: { ...validPayload, arguments: null },
    },
    {
      type: 'response_item',
      payload: { ...validPayload, arguments: { plan: [] } },
    },
  ];

  for (const event of invalidEvents) {
    assert.equal(readPlan(event), null);
  }
});

test('returns null when arguments JSON or plan shape is invalid', () => {
  const invalidArguments = [
    '',
    'not json',
    'null',
    '[]',
    '"string"',
    '42',
    JSON.stringify({}),
    JSON.stringify({ plan: null }),
    JSON.stringify({ plan: 'pending' }),
    JSON.stringify({ plan: {} }),
  ];

  for (const argumentsValue of invalidArguments) {
    assert.equal(readPlan(eventWithArguments(argumentsValue)), null);
  }
});
