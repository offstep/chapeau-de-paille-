import test from "node:test";
import assert from "node:assert/strict";
import { evaluateOpportunity } from "../src/domain/opportunity.mjs";
import { prepareOpportunityProposal, createDailyBriefing } from "../src/domain/prime-minister.mjs";
import { ACTION, ROLE, authorize } from "../src/domain/policy.mjs";

const strongRatings = {
  marketDemand: 5,
  monetization: 5,
  recurringRevenue: 5,
  marginPotential: 4,
  acquisitionEase: 4,
  capitalEfficiency: 4,
  riskControl: 4,
  strategicFit: 5
};

test("une opportunité solide est recommandée pour un pilote soumis au Président", () => {
  const result = evaluateOpportunity({
    title: "Service B2B récurrent",
    description: "Service avec revenus récurrents et coûts maîtrisés.",
    ratings: strongRatings,
    riskLevel: "low"
  });

  assert.equal(result.recommendation, "pilot");
  assert.equal(result.requiresPresidentialDecision, true);
  assert.ok(result.score >= 75);
});

test("un risque critique bloque la recommandation de pilote", () => {
  const result = evaluateOpportunity({
    title: "Opportunité risquée",
    description: "Projet à risque majeur.",
    ratings: strongRatings,
    riskLevel: "critical"
  });

  assert.equal(result.recommendation, "reject");
});

test("refuse les notes incomplètes ou hors plage", () => {
  assert.throws(() => evaluateOpportunity({
    title: "Test",
    description: "Test",
    ratings: { marketDemand: 9 }
  }), /comprise entre 0 et 5/);
});

test("seuls les rôles autorisés peuvent préparer une proposition", () => {
  assert.throws(() => prepareOpportunityProposal({
    title: "Test",
    description: "Test",
    ratings: strongRatings
  }, "agent"), /ne peut pas soumettre/);
});

test("le briefing quotidien met les meilleures opportunités en tête", () => {
  const report = createDailyBriefing({
    date: "2026-12-18",
    opportunities: [{ title: "A", score: 50 }, { title: "B", score: 90 }],
    pendingDecisions: [{ id: "d1" }],
    activeMissions: [],
    incidents: []
  });

  assert.equal(report.priorities[0].title, "B");
  assert.equal(report.pendingDecisions.length, 1);
});

test("la décision présidentielle reste réservée au Président", () => {
  assert.equal(authorize({ role: ROLE.PRIME_MINISTER, action: ACTION.DECIDE_PROPOSAL }).allowed, false);
  assert.equal(authorize({ role: ROLE.PRESIDENT, action: ACTION.DECIDE_PROPOSAL }).allowed, true);
});
