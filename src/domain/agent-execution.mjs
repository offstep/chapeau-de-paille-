const TRANSITIONS = Object.freeze({
  queued: new Set(["running", "stopped", "failed"]),
  running: new Set(["awaiting_approval", "completed", "failed", "stopped", "limit_reached"]),
  awaiting_approval: new Set(["running", "stopped", "failed"]),
  completed: new Set(),
  failed: new Set(),
  stopped: new Set(),
  limit_reached: new Set()
});

const METRICS = ["steps", "elapsedMs", "inputTokens", "outputTokens", "costMicroUsd"];
const LIMITS = [
  ["steps", "maxSteps", "max_steps"],
  ["elapsedMs", "maxDurationMs", "max_duration"],
  ["inputTokens", "maxInputTokens", "max_input_tokens"],
  ["outputTokens", "maxOutputTokens", "max_output_tokens"],
  ["costMicroUsd", "maxCostMicroUsd", "max_cost"]
];

function invalid(message) {
  return Object.assign(new TypeError(message), { statusCode: 400 });
}

export function transitionExecution(current, next) {
  if (!Object.hasOwn(TRANSITIONS, current) || !TRANSITIONS[current].has(next)) {
    throw Object.assign(new Error(`Transition d'exécution interdite : ${current} -> ${next}.`), { statusCode: 409 });
  }
  return next;
}

export function evaluateExecutionLimits(metrics, limits) {
  if (!metrics || typeof metrics !== "object" ||
      !METRICS.every(key => Number.isSafeInteger(metrics[key]) && metrics[key] >= 0)) {
    throw invalid("Execution metrics must contain non-negative safe integers.");
  }
  if (!limits || typeof limits !== "object" ||
      LIMITS.some(([, key]) => !Number.isSafeInteger(limits[key]) || limits[key] < 1)) {
    throw invalid("Execution limits must be configured as positive safe integers.");
  }
  for (const [metricKey, limitKey, reason] of LIMITS) {
    if (metrics[metricKey] > limits[limitKey]) return Object.freeze({ allowed: false, reason });
  }
  return Object.freeze({ allowed: true });
}
