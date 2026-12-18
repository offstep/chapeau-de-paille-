import test from "node:test";
import assert from "node:assert/strict";
import { ACTION, ROLE, authorize } from "../src/domain/policy.mjs";
import {
  STAFFING_STATUS,
  submitStaffingRequest,
  evaluateStaffingRequest,
  decideStaffingRequest,
  markAgentDeployed
} from "../src/domain/staffing.mjs";
import { createAuditEvent, appendAuditEvent } from "../src/domain/audit.mjs";

const validRequest = {
  title: "Analyste de marché",
  requesterInstitution: "Economie & Commerce",
  mission: "Identifier et qualifier des opportunités commerciales.",
  expectedOutcomes: ["Rapport de marché", "Liste d'opportunités priorisées"],
  requiredSkills: ["recherche", "analyse"],
  estimatedMonthlyCost: 40,
  evaluationPeriodDays: 30
};

test("seul le Président peut trancher une proposition stratégique", () => {
  assert.equal(authorize({ role: ROLE.PRIME_MINISTER, action: ACTION.DECIDE_PROPOSAL }).allowed, false);
  assert.equal(authorize({ role: ROLE.PRESIDENT, action: ACTION.DECIDE_PROPOSAL }).allowed, true);
});

test("refuse une dépense du Premier ministre sans preuve de budget délégué", () => {
  assert.equal(authorize({
    role: ROLE.PRIME_MINISTER,
    action: ACTION.EXECUTE_DELEGATED_EXPENSE
  }).allowed, false);
});

test("autorise un pilote du Premier ministre uniquement avec budget approuvé", () => {
  assert.equal(authorize({
    role: ROLE.PRIME_MINISTER,
    action: ACTION.CREATE_PILOT,
    context: { budgetApproved: true }
  }).allowed, true);
});

test("refuse le déploiement d'un agent avant validation présidentielle", () => {
  assert.equal(authorize({
    role: ROLE.STATE_MAJOR,
    action: ACTION.DEPLOY_AGENT,
    context: { staffingStatus: STAFFING_STATUS.AWAITING_PRESIDENT }
  }).allowed, false);
});

test("le circuit de renfort impose soumission, évaluation, validation puis déploiement", () => {
  const submitted = submitStaffingRequest(validRequest, ROLE.MINISTER, "2026-12-18T10:00:00.000Z");
  assert.equal(submitted.status, STAFFING_STATUS.SUBMITTED);

  const evaluated = evaluateStaffingRequest(submitted, ROLE.STATE_MAJOR, {
    justification: "Le volume de recherche dépasse la capacité actuelle.",
    recommendedSkills: ["recherche", "analyse"]
  });
  assert.equal(evaluated.status, STAFFING_STATUS.AWAITING_PRESIDENT);

  assert.throws(
    () => decideStaffingRequest(evaluated, ROLE.PRIME_MINISTER, "approve", "Besoin utile"),
    /Seul le Président/
  );

  const approved = decideStaffingRequest(
    evaluated, ROLE.PRESIDENT, "approve", "Besoin justifié et budget accepté.",
    "2026-12-18T11:00:00.000Z"
  );
  assert.equal(approved.status, STAFFING_STATUS.APPROVED);

  const deployed = markAgentDeployed(approved, ROLE.STATE_MAJOR, "2026-12-18T12:00:00.000Z");
  assert.equal(deployed.status, STAFFING_STATUS.DEPLOYED);
});

test("refuse une demande incomplète", () => {
  assert.throws(
    () => submitStaffingRequest({ title: "Incomplet" }, ROLE.MINISTER),
    /Champ obligatoire manquant/
  );
});

test("le journal d'audit ajoute un événement sans muter l'ancien journal", () => {
  const first = createAuditEvent({
    id: "evt-1",
    actorRole: ROLE.PRESIDENT,
    action: "approve_budget",
    targetType: "budget",
    targetId: "budget-1",
    outcome: "approved"
  }, "2026-12-18T12:00:00.000Z");

  const oldJournal = [];
  const newJournal = appendAuditEvent(oldJournal, first);
  assert.equal(oldJournal.length, 0);
  assert.equal(newJournal.length, 1);
  assert.equal(Object.isFrozen(first), true);
});
