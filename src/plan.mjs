const MAX_STEP_LENGTH = 160;
const REDACTED = '[已隐藏]';

const STATUS_MAP = Object.freeze({
  pending: 'pending',
  in_progress: 'running',
  completed: 'completed',
});

const SENSITIVE_PATTERNS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, REDACTED],
  [/(\bhttps?:\/\/)[^\s/@:]+:[^\s/@]+@/gi, `$1${REDACTED}@`],
  [/\b(?:bearer|basic)\s+[A-Za-z0-9._~+/=-]+/gi, REDACTED],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, REDACTED],
  [/\b(?:sk|pk|rk)-[A-Za-z0-9_-]{8,}\b/g, REDACTED],
  [/\b(?:gh[pousr]|github_pat)_[A-Za-z0-9_]{16,}\b/g, REDACTED],
  [/\b(?:xox[baprs])-[A-Za-z0-9-]{12,}\b/g, REDACTED],
  [/\bAKIA[0-9A-Z]{16}\b/g, REDACTED],
  [/\bAIza[0-9A-Za-z_-]{20,}\b/g, REDACTED],
  [
    /(["']?(?:api[\s_-]?key|access[\s_-]?token|refresh[\s_-]?token|auth(?:orization)?|client[\s_-]?secret|secret|password|passwd|pwd|private[\s_-]?key|session(?:[\s_-]?(?:id|key|token))?|cookie|credentials?)["']?\s*[:=：]\s*)(?:"[^"]*"|'[^']*'|[^\s,;，；]+)/gi,
    `$1${REDACTED}`,
  ],
  [/((?:密码|密钥|令牌|凭证|授权码)\s*[:=：]\s*)(?:"[^"]*"|'[^']*'|[^\s,;，；]+)/g, `$1${REDACTED}`],
  [/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, REDACTED],
];

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function sanitizeText(value) {
  let text = value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ');

  for (const [pattern, replacement] of SENSITIVE_PATTERNS) {
    text = text.replace(pattern, replacement);
  }

  text = text.replace(/\s+/g, ' ').trim();
  const characters = Array.from(text);
  if (characters.length <= MAX_STEP_LENGTH) return text;
  return `${characters.slice(0, MAX_STEP_LENGTH - 1).join('')}…`;
}

export function readPlanUpdate(event) {
  if (!isRecord(event) || event.type !== 'response_item') return null;

  const payload = event.payload;
  if (
    !isRecord(payload) ||
    payload.type !== 'function_call' ||
    payload.name !== 'update_plan' ||
    typeof payload.arguments !== 'string'
  ) {
    return null;
  }

  let argumentsObject;
  try {
    argumentsObject = JSON.parse(payload.arguments);
  } catch {
    return null;
  }

  if (!isRecord(argumentsObject) || !Array.isArray(argumentsObject.plan)) return null;

  const plan = [];
  for (const item of argumentsObject.plan) {
    if (!isRecord(item) || typeof item.step !== 'string' || typeof item.status !== 'string') continue;
    const step = sanitizeText(item.step);
    if (!step) continue;
    const entry = {
      step,
      status: STATUS_MAP[item.status] ?? 'unknown',
    };
    if (typeof item.phase === 'string') {
      const phase = sanitizeText(item.phase);
      if (phase) entry.phase = phase;
    }
    plan.push(entry);
  }

  const explanation = typeof argumentsObject.explanation === 'string'
    ? sanitizeText(argumentsObject.explanation)
    : null;
  return { steps: plan, explanation: explanation || null };
}

export function readPlan(event) {
  return readPlanUpdate(event)?.steps ?? null;
}
