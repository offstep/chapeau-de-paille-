import { ACTION, authorize } from "../domain/policy.mjs";
import { prepareOpportunityProposal, createDailyBriefing } from "../domain/prime-minister.mjs";
import { createDecisionProposal, listPendingDecisions, decideProposal } from "../repositories/decision-repository.mjs";
import { getPrimeMinisterSnapshot } from "../repositories/operations-repository.mjs";
import { saveReport } from "../repositories/report-repository.mjs";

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

export async function buildPresidentBriefing({ actorRole, date, authorAgentId } = {}) {\n  const permission = authorize({ role: actorRole, action: ACTION.GENERATE_DAILY_BRIEFING });\n  if (!permission.allowed) throw new Error(permission.reason);
  const [pendingDecisions, snapshot] = await Promise.all([
    listPendingDecisions(),
    getPrimeMinisterSnapshot()
  ]);

  const briefing = createDailyBriefing({
    date,
    opportunities: snapshot.opportunities,
    pendingDecisions,
    activeMissions: snapshot.activeMissions,
    incidents: snapshot.incidents,
    financialSummary: snapshot.financialSummary
  });

  return saveReport({
    ...briefing,
    metrics: {
      opportunitiesCount: snapshot.opportunities.length,
      pendingDecisionsCount: pendingDecisions.length,
      activeMissionsCount: snapshot.activeMissions.length,
      incidentsCount: snapshot.incidents.length,
      financialSummary: snapshot.financialSummary
    },
    risks: snapshot.incidents
  }, authorAgentId);
}
