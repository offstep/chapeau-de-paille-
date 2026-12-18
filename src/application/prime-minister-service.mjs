import { ACTION, authorize } from "../domain/policy.mjs";
import { prepareOpportunityProposal, createDailyBriefing } from "../domain/prime-minister.mjs";
import { createDecisionProposal, listPendingDecisions } from "../repositories/decision-repository.mjs";

export async function submitOpportunity({ actorRole, actorId, opportunity }) {
  const permission = authorize({ role: actorRole, action: ACTION.SUBMIT_DECISION_PROPOSAL });
  if (!permission.allowed) throw new Error(permission.reason);

  const proposal = prepareOpportunityProposal(opportunity, actorRole);
  return createDecisionProposal(proposal, actorId);
}

export async function buildPresidentBriefing(data) {
  const pendingDecisions = await listPendingDecisions();
  return createDailyBriefing({ ...data, pendingDecisions });
}
