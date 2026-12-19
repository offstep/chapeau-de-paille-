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
      allocations.push({ missionId: mission.id, status: "blocked_budget", assigned: [] });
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
    execution: "NOT_EXECUTED",
    note: result.allowed
      ? "Action permise par la matrice ; l'exécution reste soumise au flux applicatif et aux validations requises."
      : "Action refusée par défaut ; aucune délégation implicite."
  });
}
