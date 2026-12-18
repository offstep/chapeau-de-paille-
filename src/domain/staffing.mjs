import { ROLE } from "./policy.mjs";

export const STAFFING_STATUS = Object.freeze({
  DRAFT: "draft",
  SUBMITTED: "submitted",
  EVALUATED: "evaluated",
  AWAITING_PRESIDENT: "awaiting_presidential_approval",
  APPROVED: "approved",
  REJECTED: "rejected",
  DEPLOYED: "deployed",
  CLOSED: "closed"
});

const requiredFields = [
  "title",
  "requesterInstitution",
  "mission",
  "expectedOutcomes",
  "requiredSkills",
  "estimatedMonthlyCost",
  "evaluationPeriodDays"
];

export function validateStaffingRequest(request) {
  const errors = [];

  for (const field of requiredFields) {
    const value = request?.[field];
    if (value === undefined || value === null || value === "") {
      errors.push(`Champ obligatoire manquant : ${field}`);
    }
  }

  if (request?.estimatedMonthlyCost !== undefined &&
      (!Number.isFinite(request.estimatedMonthlyCost) || request.estimatedMonthlyCost < 0)) {
    errors.push("estimatedMonthlyCost doit être un nombre positif ou nul.");
  }

  if (request?.evaluationPeriodDays !== undefined &&
      (!Number.isInteger(request.evaluationPeriodDays) || request.evaluationPeriodDays < 1)) {
    errors.push("evaluationPeriodDays doit être un entier supérieur à zéro.");
  }

  if (request?.requiredSkills !== undefined &&
      (!Array.isArray(request.requiredSkills) || request.requiredSkills.length === 0)) {
    errors.push("requiredSkills doit contenir au moins une compétence.");
  }

  if (request?.expectedOutcomes !== undefined &&
      (!Array.isArray(request.expectedOutcomes) || request.expectedOutcomes.length === 0)) {
    errors.push("expectedOutcomes doit contenir au moins un résultat attendu.");
  }

  return { valid: errors.length === 0, errors };
}

export function submitStaffingRequest(request, actorRole, now = new Date().toISOString()) {
  if (![
    ROLE.PRESIDENT, ROLE.PRIME_MINISTER, ROLE.MINISTER,
    ROLE.GOVERNOR, ROLE.MAYOR, ROLE.NEIGHBORHOOD_CHIEF
  ].includes(actorRole)) {
    throw new Error("Ce rôle ne peut pas soumettre une demande de renfort.");
  }

  const validation = validateStaffingRequest(request);
  if (!validation.valid) {
    throw new Error(validation.errors.join(" "));
  }

  return {
    ...request,
    status: STAFFING_STATUS.SUBMITTED,
    submittedByRole: actorRole,
    submittedAt: now,
    evaluation: null,
    presidentialDecision: null,
    deployedAt: null
  };
}

export function evaluateStaffingRequest(request, actorRole, evaluation) {
  if (actorRole !== ROLE.STATE_MAJOR) {
    throw new Error("Seul l'État-major peut évaluer une demande de renfort.");
  }
  if (request.status !== STAFFING_STATUS.SUBMITTED) {
    throw new Error("La demande doit être soumise avant son évaluation.");
  }
  if (!evaluation || typeof evaluation.justification !== "string" ||
      evaluation.justification.trim().length < 10) {
    throw new Error("Une justification détaillée de l'État-major est obligatoire.");
  }

  return {
    ...request,
    status: STAFFING_STATUS.AWAITING_PRESIDENT,
    evaluation: {
      ...evaluation,
      evaluatedAt: evaluation.evaluatedAt ?? new Date().toISOString(),
      evaluatedByRole: ROLE.STATE_MAJOR
    }
  };
}

export function decideStaffingRequest(request, actorRole, decision, reason, now = new Date().toISOString()) {
  if (actorRole !== ROLE.PRESIDENT) {
    throw new Error("Seul le Président peut valider ou rejeter un renfort.");
  }
  if (request.status !== STAFFING_STATUS.AWAITING_PRESIDENT) {
    throw new Error("La demande n'attend pas une décision présidentielle.");
  }
  if (!["approve", "reject"].includes(decision)) {
    throw new Error("Décision invalide : utiliser approve ou reject.");
  }
  if (typeof reason !== "string" || reason.trim().length < 5) {
    throw new Error("La décision doit être accompagnée d'un motif.");
  }

  return {
    ...request,
    status: decision === "approve" ? STAFFING_STATUS.APPROVED : STAFFING_STATUS.REJECTED,
    presidentialDecision: {
      decision,
      reason,
      decidedAt: now,
      decidedByRole: ROLE.PRESIDENT
    }
  };
}

export function markAgentDeployed(request, actorRole, now = new Date().toISOString()) {
  if (actorRole !== ROLE.STATE_MAJOR) {
    throw new Error("Seul l'État-major peut déclarer un agent déployé.");
  }
  if (request.status !== STAFFING_STATUS.APPROVED) {
    throw new Error("Impossible de déployer un agent sans validation présidentielle.");
  }

  return {
    ...request,
    status: STAFFING_STATUS.DEPLOYED,
    deployedAt: now
  };
}
