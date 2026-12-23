import assert from "node:assert/strict";
import test from "node:test";

import { metrics } from "../src/metrics.mjs";

const tokenCount = (info) => ({
  type: "event_msg",
  payload: { type: "token_count", info },
});

test("maps token count metrics from the token_count payload", () => {
  const result = metrics(
    tokenCount({
      total_token_usage: { total_tokens: 1200 },
      last_token_usage: { input_tokens: 300 },
      model_context_window: 258400,
    }),
  );

  assert.deepEqual(result, {
    tokens: 1200,
    context: 300,
    window: 258400,
  });
});

test("does not accumulate values between calls", () => {
  const event = tokenCount({
    total_token_usage: { total_tokens: 1200 },
    last_token_usage: { input_tokens: 300 },
    model_context_window: 258400,
  });

  assert.deepEqual(metrics(event), metrics(event));
});

test("returns null for missing metric fields and preserves zero", () => {
  assert.deepEqual(
    metrics(tokenCount({ total_token_usage: { total_tokens: 42 } })),
    { tokens: 42, context: null, window: null },
  );
  assert.deepEqual(metrics(tokenCount({})), {
    tokens: null,
    context: null,
    window: null,
  });
  assert.deepEqual(
    metrics(
      tokenCount({
        total_token_usage: { total_tokens: 0 },
        last_token_usage: { input_tokens: 0 },
        model_context_window: 0,
      }),
    ),
    { tokens: 0, context: 0, window: 0 },
  );
});

test("returns null for events outside the token_count shape", () => {
  assert.equal(metrics(null), null);
  assert.equal(
    metrics({ type: "event_msg", payload: { type: "other", info: {} } }),
    null,
  );
  assert.equal(
    metrics({ type: "event_msg", payload: { type: "token_count" } }),
    null,
  );
  assert.equal(
    metrics({ type: "response_item", payload: { type: "token_count", info: {} } }),
    null,
  );
});
