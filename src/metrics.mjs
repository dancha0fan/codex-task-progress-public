const numberOrNull = (value) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

const fromUsage = (usage) => ({
  tokens: numberOrNull(usage.total_token_usage?.total_tokens ?? usage.total_tokens),
  context: numberOrNull(
    usage.last_token_usage?.input_tokens ??
      usage.last?.input_tokens ??
      usage.last_input_tokens ??
      usage.input_tokens,
  ),
  window: numberOrNull(usage.model_context_window ?? usage.context_window),
});

export function metrics(event) {
  if (!["event_msg","token_usage_record"].includes(event?.type) || !event.payload) {
    return null;
  }

  const { type, info, thread_token_usage: threadUsage } = event.payload;

  if (type === "token_count" && info && typeof info === "object") {
    return fromUsage(info);
  }

  if (
    (event.type === "token_usage_record" || type === "token_usage_record") &&
    threadUsage &&
    typeof threadUsage === "object"
  ) {
    return {tokens:numberOrNull(threadUsage.total_tokens),context:numberOrNull(event.payload.usage?.input_tokens),window:null};
  }

  return null;
}
