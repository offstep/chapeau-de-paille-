import { ACTION, authorize } from "../domain/policy.mjs";
import { prepareOpportunityProposal, createDailyBriefing } from "../domain/prime-minister.mjs";
import { createDecisionProposal, listPendingDecisions, decideProposal } from "../repositories/decision-repository.mjs";
export async function submitOpportunity({ actorRole, actorId, opportunity }) {
  const permission = authorize({ role: actorRole, action: ACTION.SUBMIT_DECISION_PROPOSAL });
  if (!permission.allowed) throw new Error(permission.reason);
  return createDecisionProposal(prepareOpportunityProposal(opportunity, actorRole), actorId);
}
export async function resolveDecision({ actorRole, presidentId, decisionId, outcome, rationale }) {
  const permission = authorize({ role: actorRole, action: ACTION.DECIDE_PROPOSAL });
  if (!permission.allowed) throw new Error(permission.reason);
  return decideProposal({ decisionId, outcome, presidentId, rationale });
}
export async function buildPresidentBriefing(data) {
  const pendingDecisions = await listPendingDecisions();
  return createDailyBriefing({ ...data, pendingDecisions });
}
