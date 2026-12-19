import test from "node:test";
import assert from "node:assert/strict";
import {
  assessRisks,
  evaluateGovernanceRequest,
  proposeResourceAllocation,
  runOpportunityAssessment
} from "../src/skills/adapters.mjs";
import { ACTION, ROLE } from "../src/domain/policy.mjs";

const ratings = {
  marketDemand: 5, monetization: 5, recurringRevenue: 5, marginPotential: 5,
  acquisitionEase: 5, capitalEfficiency: 5, riskControl: 5, strategicFit: 5
};

test("l'adaptateur opportunité conserve le barème officiel et propose un pilote sans l'autoriser", () => {
  const result = runOpportunityAssessment({ title: "A", description: "B", ratings });
  assert.equal(result.score, 100);
  assert.equal(result.recommendation, "pilot");
  assert.equal(result.requiresPresidentialDecision, true);
});

test("un risque critique bloque une recommandation de lancement", () => {
  const result = assessRisks({
    subject: "Mission",
    risks: [{ description: "Exposition critique", probability: 4, impact: 5 }]
  });
  assert.equal(result.hasCriticalRisk, true);
  assert.equal(result.launchRecommendation, "blocked_pending_explicit_review");
  assert.equal(result.execution, "NOT_EXECUTED");
});

test("une analyse de risque sans criticité peut être examinée", () => {
  const result = assessRisks({
    subject: "Mission",
    risks: [{ description: "Retard mineur", probability: 1, impact: 2 }]
  });
  assert.equal(result.hasCriticalRisk, false);
  assert.equal(result.launchRecommendation, "may_be_considered");
});

test("les notes de risque hors échelle sont refusées", () => {
  assert.throws(() => assessRisks({
    subject: "Mission",
    risks: [{ description: "Risque", probability: 0, impact: 2 }]
  }), /entier entre 1 et 5/);
});

test("une mission sans mandat ne reçoit aucune ressource", () => {
  const result = proposeResourceAllocation({
    missions: [{ id: "m1", mandateApproved: false, priority: 5, demands: [], cost: 0 }],
    resources: [{ id: "dev", capacity: 2 }],
    budgetCap: 100
  });
  assert.equal(result.allocations[0].status, "blocked_no_mandate");
});

test("la capacité n'est jamais dépassée entre plusieurs missions", () => {
  const result = proposeResourceAllocation({
    missions: [
      { id: "m1", mandateApproved: true, priority: 5, demands: [{ resourceId: "dev", units: 2 }], cost: 10 },
      { id: "m2", mandateApproved: true, priority: 4, demands: [{ resourceId: "dev", units: 1 }], cost: 10 }
    ],
    resources: [{ id: "dev", capacity: 2 }],
    budgetCap: 100
  });
  assert.deepEqual(result.allocations.map((x) => x.status), ["proposed", "blocked_capacity"]);
  assert.equal(result.remainingCapacity.dev, 0);
  assert.equal(result.execution, "NOT_EXECUTED");
});

test("les demandes répétées pour une même ressource sont agrégées avant validation", () => {
  const result = proposeResourceAllocation({
    missions: [{
      id: "m-duplicate",
      mandateApproved: true,
      priority: 5,
      demands: [
        { resourceId: "dev", units: 2 },
        { resourceId: "dev", units: 2 }
      ],
      cost: 0
    }],
    resources: [{ id: "dev", capacity: 3 }],
    budgetCap: 10
  });
  assert.equal(result.allocations[0].status, "blocked_capacity");
  assert.equal(result.remainingCapacity.dev, 3);
});

test("un dépassement budgétaire bloque la mission", () => {
  const result = proposeResourceAllocation({
    missions: [{ id: "m1", mandateApproved: true, priority: 5, demands: [], cost: 11 }],
    resources: [],
    budgetCap: 10
  });
  assert.equal(result.allocations[0].status, "blocked_budget");
  assert.equal(result.proposedBudget, 0);
});

test("seul le Président peut décider une proposition", () => {
  const denied = evaluateGovernanceRequest({ role: ROLE.PRIME_MINISTER, action: ACTION.DECIDE_PROPOSAL });
  const allowed = evaluateGovernanceRequest({ role: ROLE.PRESIDENT, action: ACTION.DECIDE_PROPOSAL });
  assert.equal(denied.allowed, false);
  assert.equal(allowed.allowed, true);
  assert.equal(allowed.authorityGranted, false);
});

test("un pilote du Premier ministre exige une enveloppe approuvée", () => {
  const denied = evaluateGovernanceRequest({
    role: ROLE.PRIME_MINISTER, action: ACTION.CREATE_PILOT, context: { budgetApproved: false }
  });
  assert.equal(denied.allowed, false);
});
