/**
 * AI Usage Governor — deterministic OpenAI cost control.
 * No model call is made here; quotas are checked by ordinary code.
 * Rates are injected and expressed in micro-USD per million tokens.
 */
function deny(reason) { return Object.freeze({ allowed:false, status:"denied", reason }); }
function validInt(value) { return Number.isSafeInteger(value) && value >= 0; }
function costMicroUsd({inputTokens,outputTokens,inputRateMicroUsdPerMillion,outputRateMicroUsdPerMillion}) {
  if (![inputTokens,outputTokens,inputRateMicroUsdPerMillion,outputRateMicroUsdPerMillion].every(validInt)) throw new TypeError("Invalid token count or model rate.");
  const amount=(inputTokens*inputRateMicroUsdPerMillion+outputTokens*outputRateMicroUsdPerMillion)/1_000_000;
  if (!Number.isSafeInteger(Math.ceil(amount))) throw new RangeError("Cost exceeds safe numeric range.");
  return Math.ceil(amount);
}
export function evaluateAiCall({actorId,model,estimatedInputTokens,maxOutputTokens,pricing,policy,usage}) {
  if (typeof actorId!=="string"||!actorId.trim()||typeof model!=="string"||!model.trim()) return deny("Agent identity and model are required.");
  if (![estimatedInputTokens,maxOutputTokens].every(validInt)||estimatedInputTokens>10_000_000||maxOutputTokens>10_000_000) return deny("Invalid token estimate.");
  if (!pricing||!validInt(pricing.inputRateMicroUsdPerMillion)||!validInt(pricing.outputRateMicroUsdPerMillion)) return deny("Model pricing is not configured.");
  const agent=policy?.agents?.[actorId];
  if (!agent||agent.enabled!==true) return deny("Agent is not allowed to use the AI API.");
  if (!Array.isArray(agent.models)||!agent.models.includes(model)) return deny("Model is not allowed for this agent.");
  const values=[policy.globalMonthlyLimitMicroUsd,agent.monthlyLimitMicroUsd,usage?.globalMonthlySpentMicroUsd,usage?.agents?.[actorId]?.monthlySpentMicroUsd];
  if (!values.every(validInt)) return deny("Invalid budget or usage counter.");
  const estimate=costMicroUsd({inputTokens:estimatedInputTokens,outputTokens:maxOutputTokens,inputRateMicroUsdPerMillion:pricing.inputRateMicroUsdPerMillion,outputRateMicroUsdPerMillion:pricing.outputRateMicroUsdPerMillion});
  if (usage.globalMonthlySpentMicroUsd+estimate>policy.globalMonthlyLimitMicroUsd) return deny("Global monthly limit reached or insufficient.");
  if (usage.agents[actorId].monthlySpentMicroUsd+estimate>agent.monthlyLimitMicroUsd) return deny("Agent monthly limit reached or insufficient.");
  return Object.freeze({allowed:true,status:"authorized",actorId,model,estimatedCostMicroUsd:estimate,maxOutputTokens,execution:"NOT_EXECUTED"});
}
export function calculateAiUsageCost({inputTokens,outputTokens,pricing}) {
  return costMicroUsd({inputTokens,outputTokens,inputRateMicroUsdPerMillion:pricing?.inputRateMicroUsdPerMillion,outputRateMicroUsdPerMillion:pricing?.outputRateMicroUsdPerMillion});
}
export function createAiUsageEvent({actorId,model,missionId=null,inputTokens,outputTokens,pricing,providerRequestId=null}) {
  if (typeof actorId!=="string"||!actorId.trim()||typeof model!=="string"||!model.trim()) throw new TypeError("Agent and model are required.");
  return Object.freeze({actorId,model,missionId,inputTokens,outputTokens,costMicroUsd:calculateAiUsageCost({inputTokens,outputTokens,pricing}),providerRequestId,eventType:"ai_model_usage"});
}
