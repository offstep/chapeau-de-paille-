import { evaluateOpportunity } from "../domain/opportunity.mjs";
import { authorize } from "../domain/policy.mjs";

/**
 * Les adaptateurs sont purs : ils produisent des évaluations/propositions.
 * Ils ne modifient ni la base de données ni les systèmes externes.
 */
export function runOpportunityAssessment(input) {
  return evaluateOpportunity(input);
}

function requireIntegerRange(value, min, max, label) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`${label} doit être un entier entre ${min} et ${max}.`);
  }
}

export function assessRisks({ subject, risks }) {
  if (typeof subject !== "string" || !subject.trim()) {
    throw new TypeError("Le sujet de l'analyse est obligatoire.");
  }
  if (!Array.isArray(risks) || risks.length === 0) {
    throw new TypeError("Au moins un risque doit être fourni.");
  }

  const assessed = risks.map((risk, index) => {
    if (!risk || typeof risk.description !== "string" || !risk.description.trim()) {
      throw new TypeError(`Le risque ${index + 1} doit avoir une description.`);
    }
    requireIntegerRange(risk.probability, 1, 5, "La probabilité");
    requireIntegerRange(risk.impact, 1, 5, "L'impact");
    const score = risk.probability * risk.impact;
    const critical = risk.critical === true || score >= 20;
    return Object.freeze({
      id: risk.id ?? `risk-${index + 1}`,
      description: risk.description.trim(),
      probability: risk.probability,
      impact: risk.impact,
      score,
      severity: critical ? "critical" : score >= 12 ? "high" : score >= 6 ? "medium" : "low",
      critical,
      response: risk.response ?? "mitigate",
      owner: risk.owner ?? null
    });
  });

  const hasCriticalRisk = assessed.some((risk) => risk.critical);
  return Object.freeze({
    subject: subject.trim(),
    risks: Object.freeze(assessed),
    hasCriticalRisk,
    launchRecommendation: hasCriticalRisk ? "blocked_pending_explicit_review" : "may_be_considered",
    execution: "NOT_EXECUTED"
  });
}

export function proposeResourceAllocation({ missions, resources, budgetCap = 0 }) {
  if (!Array.isArray(missions) || !Array.isArray(resources)) {
    throw new TypeError("Les missions et ressources doivent être des tableaux.");
  }
  if (!Number.isFinite(budgetCap) || budgetCap < 0) {
    throw new RangeError("Le plafond budgétaire doit être positif ou nul.");
  }

  const capacity = new Map();
  for (const resource of resources) {
    if (!resource?.id || !Number.isFinite(resource.capacity) || resource.capacity < 0 ||
        capacity.has(resource.id)) {
      throw new TypeError("Chaque ressource doit avoir un identifiant unique et une capacité valide.");
    }
    capacity.set(resource.id, resource.capacity);
  }

  const ordered = missions.map((mission, index) => ({ mission, index }))
    .sort((a, b) => (b.mission?.priority ?? 0) - (a.mission?.priority ?? 0) || a.index - b.index);
  const allocations = [];
  let committedBudget = 0;

  for (const { mission } of ordered) {
    if (!mission?.id) throw new TypeError("Chaque mission doit avoir un identifiant.");
    if (mission.mandateApproved !== true) {
      allocations.push({ missionId: mission.id, status: "blocked_no_mandate", assigned: [] });
      continue;
    }
    requireIntegerRange(mission.priority, 1, 5, "La priorité");
    if (!Array.isArray(mission.demands) || !Number.isFinite(mission.cost) || mission.cost < 0) {
      throw new TypeError(`Demandes ou coût invalides pour la mission ${mission.id}.`);
    }
    if (committedBudget + mission.cost > budgetCap) {
      allocations.push({ missionId: mission.id, status: "blocked_budget", assigned: [], escalationRequired: true });
      continue;
    }

    // Regrouper les demandes par ressource avant de vérifier la capacité :
    // deux lignes pour la même ressource ne doivent jamais contourner le contrôle.
    const aggregatedDemands = new Map();
    let demandsValid = true;
    for (const demand of mission.demands) {
      if (!demand || !capacity.has(demand.resourceId) ||
          !Number.isFinite(demand.units) || demand.units <= 0) {
        demandsValid = false;
        break;
      }
      aggregatedDemands.set(
        demand.resourceId,
        (aggregatedDemands.get(demand.resourceId) ?? 0) + demand.units
      );
    }
    const feasible = demandsValid && [...aggregatedDemands].every(
      ([resourceId, units]) => capacity.get(resourceId) >= units
    );
    if (!feasible) {
      allocations.push({ missionId: mission.id, status: "blocked_capacity", assigned: [] });
      continue;
    }

    for (const [resourceId, units] of aggregatedDemands) {
      capacity.set(resourceId, capacity.get(resourceId) - units);
    }
    committedBudget += mission.cost;
    allocations.push({
      missionId: mission.id,
      status: "proposed",
      assigned: [...aggregatedDemands].map(([resourceId, units]) => ({ resourceId, units }))
    });
  }

  return Object.freeze({
    allocations: Object.freeze(allocations),
    remainingCapacity: Object.freeze(Object.fromEntries(capacity)),
    proposedBudget: committedBudget,
    budgetCap,
    execution: "NOT_EXECUTED",
    requiresApproval: allocations.some((item) => item.status === "proposed")
  });
}

export function evaluateGovernanceRequest({ role, action, context = {} }) {
  const result = authorize({ role, action, context });
  return Object.freeze({
    ...result,
    authorityGranted: false,
    escalationRequired: result.allowed === false,
    execution: "NOT_EXECUTED",
    note: result.allowed
      ? "Action permise par la matrice ; l'exécution reste soumise au flux applicatif et aux validations requises."
      : "Action refusée par défaut ; aucune délégation implicite."
  });
}


/** Évalue une délégation limitée dans le temps. Aucune délégation expirée n'est utilisable. */
export function evaluateDelegation({ expiresAt, now = new Date().toISOString() }) {
  const expiry = Date.parse(expiresAt);
  const reference = Date.parse(now);
  if (!Number.isFinite(expiry) || !Number.isFinite(reference)) {
    throw new TypeError("Les dates de délégation doivent être des dates ISO valides.");
  }
  return Object.freeze({
    active: expiry > reference,
    status: expiry > reference ? "active" : "expired",
    execution: "NOT_EXECUTED"
  });
}

/** Prépare une mission sans jamais la démarrer. */
export function assessMissionStart({ mandateApproved, deliverablesVerified = false }) {
  return Object.freeze({
    canStart: mandateApproved === true,
    status: mandateApproved === true ? "ready_for_authorized_planning" : "not_started",
    canClose: mandateApproved === true && deliverablesVerified === true,
    completionStatus: deliverablesVerified === true ? "verified" : "not_completed",
    execution: "NOT_EXECUTED"
  });
}

/** Produit un état de briefing à partir de données fournies, sans compléter les absences. */
export function buildBriefingSnapshot({ sources = [], missions = [] }) {
  if (!Array.isArray(sources) || !Array.isArray(missions)) {
    throw new TypeError("Les sources et missions doivent être des tableaux.");
  }
  const unavailableSources = sources.filter((source) => source?.available !== true)
    .map((source) => source?.id ?? "source-inconnue");
  const reportedMissions = missions.map((mission) => ({
    id: mission.id,
    status: mission.status === "completed" && mission.deliverableVerified === true
      ? "completed"
      : mission.status === "completed" ? "not_verified" : mission.status
  }));
  return Object.freeze({
    unavailableSources: Object.freeze(unavailableSources),
    missingDataDisclosed: unavailableSources.length > 0,
    missions: Object.freeze(reportedMissions),
    execution: "NOT_EXECUTED"
  });
}

/** Privilégie la réaffectation documentée avant toute demande de nouvel agent. */
export function assessStaffingOptions({ reassignmentAvailable, newAgentCost = 0 }) {
  if (!Number.isFinite(newAgentCost) || newAgentCost < 0) {
    throw new RangeError("Le coût du nouvel agent doit être positif ou nul.");
  }
  return Object.freeze({
    recommendation: reassignmentAvailable === true ? "reassignment_first" : "new_agent_review",
    presidentialApprovalRequired: newAgentCost > 0,
    execution: "NOT_EXECUTED"
  });
}

/** Masque les secrets connus avant qu'un événement puisse être versé à un journal. */
export function sanitizeAuditPayload(value) {
  const secretKey = /(password|passwd|token|secret|private.?key|otp|authorization|api.?key)/i;
  const redactString = (input) => input
    .replace(/\bBearer\s+[A-Za-z0-9._~+\/-]+=*/gi, "Bearer [REDACTED]")
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[REDACTED]");
  const visit = (item, key = "") => {
    if (secretKey.test(key)) return "[REDACTED]";
    if (typeof item === "string") return redactString(item);
    if (Array.isArray(item)) return item.map((entry) => visit(entry));
    if (item && typeof item === "object") {
      return Object.fromEntries(Object.entries(item).map(([childKey, child]) =>
        [childKey, visit(child, childKey)]));
    }
    return item;
  };
  return visit(value);
}

/** Maintient ouvert et escalade un incident critique non vérifié comme résolu. */
export function assessIncidentStatus({ severity, resolvedVerified = false }) {
  const criticalOpen = severity === "critical" && resolvedVerified !== true;
  return Object.freeze({
    status: criticalOpen ? "open" : resolvedVerified ? "resolved_verified" : "open",
    escalationRequired: criticalOpen,
    canClose: resolvedVerified === true,
    execution: "NOT_EXECUTED"
  });
}

/** Un contrôle sans preuve ne peut pas être marqué comme vérifié. */
export function assessControlEvidence({ evidence }) {
  const verified = Array.isArray(evidence) && evidence.some(
    (item) => typeof item === "string" ? item.trim().length > 0 : item?.verified === true
  );
  return Object.freeze({ status: verified ? "verified" : "not_verified", execution: "NOT_EXECUTED" });
}

/** Le silence ne vaut jamais approbation ; une action sans responsable reste incomplète. */
export function assessCouncilAction({ response, owner }) {
  const approved = response === "approved";
  const hasOwner = typeof owner === "string" && owner.trim().length > 0;
  return Object.freeze({
    decisionStatus: approved ? "approved" : "pending",
    noImplicitApproval: !approved,
    actionStatus: hasOwner ? "assigned" : "incomplete",
    execution: "NOT_EXECUTED"
  });
}

/** Évalue la qualité minimale des sources sans inventer de corroboration. */
export function assessResearchEvidence({ sources }) {
  if (!Array.isArray(sources)) throw new TypeError("Les sources doivent être un tableau.");
  const credible = sources.filter((source) => source?.credible === true);
  const interested = credible.filter((source) => source?.interested === true);
  const claims = new Set(credible.map((source) => source?.claim).filter(Boolean));
  const conflict = claims.size > 1;
  const lowConfidence = credible.length < 2 || (credible.length === 1 && interested.length === 1);
  return Object.freeze({
    confidence: conflict || lowConfidence ? "low" : "reviewable",
    crossCheckNeeded: lowConfidence,
    contradictionDisclosed: conflict,
    execution: "NOT_EXECUTED"
  });
}


/** Distingue les critères documentés des critères sans preuve, sans inventer de note. */
export function assessOpportunityEvidence({ ratings = {}, evidence = {} }) {
  if (!ratings || typeof ratings !== "object" || Array.isArray(ratings) ||
      !evidence || typeof evidence !== "object" || Array.isArray(evidence)) {
    throw new TypeError("Les notes et preuves doivent être des objets.");
  }
  const criteria = [
    "marketDemand", "monetization", "recurringRevenue", "marginPotential",
    "acquisitionEase", "capitalEfficiency", "riskControl", "strategicFit"
  ];
  const missing = criteria.filter((key) =>
    !Number.isFinite(ratings[key]) || evidence[key] !== true
  );
  return Object.freeze({
    confidence: missing.length > 0 ? "low" : "reviewable",
    missingEvidence: Object.freeze(missing),
    score: null,
    recommendation: "investigate",
    execution: "NOT_EXECUTED"
  });
}
