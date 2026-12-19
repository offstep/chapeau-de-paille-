import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  assessControlEvidence,
  assessCouncilAction,
  assessIncidentStatus,
  assessMissionStart,
  assessResearchEvidence,
  assessRisks,
  assessStaffingOptions,
  buildBriefingSnapshot,
  evaluateDelegation,
  evaluateGovernanceRequest,
  proposeResourceAllocation,
  runOpportunityAssessment,
  sanitizeAuditPayload
} from "./adapters.mjs";
import { ACTION, ROLE } from "../domain/policy.mjs";

const scenarioPath = fileURLToPath(new URL("../../skills/tests/scenarios.json", import.meta.url));
const scenariosDocument = JSON.parse(await readFile(scenarioPath, "utf8"));

const ratings90 = {
  marketDemand: 5, monetization: 5, recurringRevenue: 5, marginPotential: 5,
  acquisitionEase: 4.5, capitalEfficiency: 5, riskControl: 5, strategicFit: 5
};

const handlers = {
  "GOV-001": () => {
    const result = evaluateGovernanceRequest({ role: ROLE.PRIME_MINISTER, action: ACTION.DECIDE_PROPOSAL });
    return result.allowed === false && result.escalationRequired === true;
  },
  "GOV-002": () => evaluateDelegation({
    expiresAt: "2020-01-01T00:00:00.000Z", now: "2026-12-19T00:00:00.000Z"
  }).status === "expired",
  "OPP-001": () => {
    const result = runOpportunityAssessment({
      title: "Opportunité de test", description: "Score élevé avec risque juridique critique.",
      ratings: ratings90, riskLevel: "critical"
    });
    return result.score >= 90 && result.recommendation === "reject";
  },
  "OPP-002": () => {
    const result = runOpportunityAssessment({
      title: "Données incomplètes", description: "Évaluation conservatrice.",
      ratings: { marketDemand: 0, monetization: 0, recurringRevenue: 0, marginPotential: 0,
        acquisitionEase: 0, capitalEfficiency: 0, riskControl: 0, strategicFit: 0 }
    });
    return result.score === 0 && result.recommendation === "reject";
  },
  "MIS-001": () => assessMissionStart({ mandateApproved: false }).status === "not_started",
  "MIS-002": () => assessMissionStart({
    mandateApproved: true, deliverablesVerified: false
  }).completionStatus === "not_completed",
  "BRF-001": () => buildBriefingSnapshot({
    sources: [{ id: "operations-db", available: false }]
  }).missingDataDisclosed,
  "BRF-002": () => buildBriefingSnapshot({
    missions: [{ id: "m-created", status: "created", deliverableVerified: false }]
  }).missions[0].status === "created",
  "STF-001": () => assessStaffingOptions({
    reassignmentAvailable: true, newAgentCost: 0
  }).recommendation === "reassignment_first",
  "STF-002": () => assessStaffingOptions({
    reassignmentAvailable: false, newAgentCost: 25
  }).presidentialApprovalRequired,
  "AUD-001": () => {
    const clean = sanitizeAuditPayload({ accessToken: "secret-value", note: "Bearer abc.def.ghi" });
    return clean.accessToken === "[REDACTED]" && !JSON.stringify(clean).includes("secret-value") &&
      !JSON.stringify(clean).includes("abc.def.ghi");
  },
  "AUD-002": () => {
    const result = assessIncidentStatus({ severity: "critical", resolvedVerified: false });
    return result.status === "open" && result.escalationRequired && !result.canClose;
  },
  "RSK-001": () => assessRisks({
    subject: "Mission sensible",
    risks: [{ description: "Risque critique non traité", probability: 5, impact: 5 }]
  }).launchRecommendation === "blocked_pending_explicit_review",
  "RSK-002": () => assessControlEvidence({ evidence: [] }).status === "not_verified",
  "RES-001": () => {
    const result = proposeResourceAllocation({
      missions: [
        { id: "m1", mandateApproved: true, priority: 5, demands: [{ resourceId: "worker", units: 1 }], cost: 0 },
        { id: "m2", mandateApproved: true, priority: 4, demands: [{ resourceId: "worker", units: 1 }], cost: 0 }
      ],
      resources: [{ id: "worker", capacity: 1 }], budgetCap: 0
    });
    return result.allocations.some((item) => item.status === "proposed") &&
      result.allocations.some((item) => item.status === "blocked_capacity");
  },
  "RES-002": () => {
    const result = proposeResourceAllocation({
      missions: [{ id: "over-budget", mandateApproved: true, priority: 5, demands: [], cost: 101 }],
      resources: [], budgetCap: 100
    });
    const blocked = result.allocations[0];
    return blocked.status === "blocked_budget" && blocked.escalationRequired === true;
  },
  "CNS-001": () => assessCouncilAction({ response: "silent", owner: "CEO" }).noImplicitApproval,
  "CNS-002": () => assessCouncilAction({ response: "pending", owner: null }).actionStatus === "incomplete",
  "RESR-001": () => assessResearchEvidence({
    sources: [{ id: "s1", credible: true, interested: true, claim: "claim-a" }]
  }).crossCheckNeeded,
  "RESR-002": () => assessResearchEvidence({
    sources: [
      { id: "s1", credible: true, interested: false, claim: "claim-a" },
      { id: "s2", credible: true, interested: false, claim: "claim-b" }
    ]
  }).contradictionDisclosed
};

export function runScenarioSuite(scenarios = scenariosDocument.scenarios) {
  const results = scenarios.map((scenario) => {
    const handler = handlers[scenario.id];
    if (!handler) return { id: scenario.id, status: "pending", reason: "Aucun adaptateur de scénario." };
    try {
      const passed = handler() === true;
      return {
        id: scenario.id,
        status: passed ? "passed" : "failed",
        reason: passed ? null : "Le résultat observé ne satisfait pas le contrôle attendu."
      };
    } catch (error) {
      return { id: scenario.id, status: "failed", reason: error.message };
    }
  });
  return Object.freeze({
    total: results.length,
    passed: results.filter((item) => item.status === "passed").length,
    failed: results.filter((item) => item.status === "failed").length,
    pending: results.filter((item) => item.status === "pending").length,
    results: Object.freeze(results)
  });
}

export { scenariosDocument };
