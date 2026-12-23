const ACTIONS = new Set(["delegate", "complete", "blocked", "request_approval"]);
const PRIORITIES = new Set(["low", "normal", "high", "urgent"]);
const SAFE_OPERATIONS = new Set(["internal_research", "internal_analysis", "delegate"]);
const APPROVAL_OPERATIONS = new Set(["external_publish", "external_message", "financial_transaction", "account_change", "irreversible"]);

function boundedText(value, field, max, { optional = false } = {}) {
  if (optional && (value === undefined || value === null || value === "")) return "";
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw Object.assign(new Error(`${field} doit être un texte de 1 à ${max} caractères.`), { statusCode: 400 });
  }
  return value.trim();
}

function boundedJson(value, field, maxBytes) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw Object.assign(new Error(`${field} doit être un objet JSON.`), { statusCode: 400 });
  }
  let serialized;
  try { serialized = JSON.stringify(value); } catch {
    throw Object.assign(new Error(`${field} n'est pas sérialisable.`), { statusCode: 400 });
  }
  if (new TextEncoder().encode(serialized).byteLength > maxBytes) {
    throw Object.assign(new Error(`${field} dépasse la taille autorisée.`), { statusCode: 400 });
  }
  return JSON.parse(serialized);
}

export function normalizeDirectorDecision({ decision, availableAgentIds = [] } = {}) {
  if (!decision || typeof decision !== "object" || Array.isArray(decision)) {
    throw Object.assign(new Error("Une décision structurée du directeur est obligatoire."), { statusCode: 400 });
  }
  if (!ACTIONS.has(decision.action)) {
    throw Object.assign(new Error("Action du directeur inconnue : refus par défaut."), { statusCode: 400 });
  }

  const normalized = {
    action: decision.action,
    summary: boundedText(decision.summary, "summary", 2000),
    rationale: boundedText(decision.rationale, "rationale", 3000),
    delegations: [],
    result: null,
    approvalRequest: null,
    operations: []
  };

  if (decision.action === "delegate") {
    if (!Array.isArray(decision.delegations) || decision.delegations.length < 1 || decision.delegations.length > 10) {
      throw Object.assign(new Error("Une délégation doit contenir entre 1 et 10 tâches."), { statusCode: 400 });
    }
    const available = new Set(availableAgentIds);
    const seen = new Set();
    normalized.delegations = decision.delegations.map((task, index) => {
      if (!task || typeof task !== "object" || Array.isArray(task)) {
        throw Object.assign(new Error(`Tâche déléguée ${index + 1} invalide.`), { statusCode: 400 });
      }
      const assignedAgentId = boundedText(task.assignedAgentId, "assignedAgentId", 64);
      if (!available.has(assignedAgentId) || seen.has(assignedAgentId)) {
        throw Object.assign(new Error("Le directeur ne peut déléguer qu'à des agents actifs disponibles, sans doublon."), { statusCode: 400 });
      }
      seen.add(assignedAgentId);
      const priority = task.priority ?? "normal";
      if (!PRIORITIES.has(priority)) throw Object.assign(new Error("Priorité de délégation invalide."), { statusCode: 400 });
      const requiredCapabilities = task.requiredCapabilities ?? [];
      if (!Array.isArray(requiredCapabilities) || requiredCapabilities.length > 20 ||
          requiredCapabilities.some(item => typeof item !== "string" || !item.trim() || item.length > 80)) {
        throw Object.assign(new Error("Liste de compétences requises invalide."), { statusCode: 400 });
      }
      return {
        assignedAgentId,
        title: boundedText(task.title, "title", 160),
        objective: boundedText(task.objective, "objective", 2000),
        priority,
        requiredCapabilities: [...new Set(requiredCapabilities.map(item => item.trim()))]
      };
    });
  } else if (decision.action === "complete") {
    normalized.result = boundedJson(decision.result, "result", 20000);
  } else if (decision.action === "blocked") {
    normalized.result = boundedJson(decision.result ?? { reason: normalized.summary }, "result", 20000);
  } else {
    const request = decision.approvalRequest;
    if (!request || typeof request !== "object" || Array.isArray(request)) {
      throw Object.assign(new Error("Une demande d'approbation détaillée est obligatoire."), { statusCode: 400 });
    }
    normalized.approvalRequest = {
      operation: boundedText(request.operation, "approvalRequest.operation", 120),
      reason: boundedText(request.reason, "approvalRequest.reason", 2000),
      estimatedCost: request.estimatedCost === undefined ? null : Number(request.estimatedCost),
      currency: request.currency === undefined ? null : boundedText(request.currency, "approvalRequest.currency", 3)
    };
    if (normalized.approvalRequest.estimatedCost !== null &&
        (!Number.isFinite(normalized.approvalRequest.estimatedCost) || normalized.approvalRequest.estimatedCost < 0)) {
      throw Object.assign(new Error("Le coût estimé doit être un nombre positif ou nul."), { statusCode: 400 });
    }
  }

  if (decision.operations !== undefined) {
    if (!Array.isArray(decision.operations) || decision.operations.length > 20) {
      throw Object.assign(new Error("La liste des opérations proposées est invalide."), { statusCode: 400 });
    }
    normalized.operations = decision.operations.map(operation => {
      const kind = boundedText(operation?.kind, "operations.kind", 80);
      if (!SAFE_OPERATIONS.has(kind) && !APPROVAL_OPERATIONS.has(kind)) {
        throw Object.assign(new Error("Opération inconnue : refus par défaut."), { statusCode: 400 });
      }
      return { kind, description: boundedText(operation.description, "operations.description", 500) };
    });
  }

  const approvalRequired = normalized.operations.some(operation => APPROVAL_OPERATIONS.has(operation.kind));
  if (approvalRequired && decision.action !== "request_approval") {
    throw Object.assign(new Error("Cette décision contient une opération réservée à l'approbation humaine."), { statusCode: 403 });
  }
  if (decision.action === "request_approval" && !approvalRequired) {
    throw Object.assign(new Error("La demande doit identifier une opération nécessitant réellement une approbation."), { statusCode: 400 });
  }

  return normalized;
}

export function buildDirectorDecisionContext({ agent, workItem, childResults = [], mandate = "", objectives = [] } = {}) {
  if (!agent?.id || !workItem?.id || !workItem?.objective) {
    throw Object.assign(new Error("Le contexte du directeur et de sa tâche est incomplet."), { statusCode: 400 });
  }
  return {
    director: {
      id: agent.id,
      name: boundedText(agent.name ?? "Directeur", "director.name", 160),
      role: boundedText(agent.role ?? "director", "director.role", 80),
      capabilities: Array.isArray(agent.capabilities) ? agent.capabilities.slice(0, 50) : []
    },
    workItem: {
      id: workItem.id,
      title: boundedText(workItem.title ?? "Mission", "workItem.title", 160),
      objective: boundedText(workItem.objective, "workItem.objective", 4000),
      priority: PRIORITIES.has(workItem.priority) ? workItem.priority : "normal"
    },
    mandate: boundedText(mandate, "mandate", 4000, { optional: true }),
    objectives: Array.isArray(objectives) ? objectives.slice(0, 30) : [],
    delegatedResults: Array.isArray(childResults) ? childResults.slice(0, 10).map(item => ({
      id: item.id, title: item.title, status: item.status, result: item.result ?? null,
      error: item.error_summary ?? null
    })) : [],
    decisionRules: [
      "Respecte le mandat et les objectifs du pôle.",
      "Délègue uniquement aux agents actifs que le système te présente comme disponibles.",
      "N'invente jamais un agent, une compétence, un résultat ou une autorisation.",
      "Les recherches, analyses et délégations internes sont permises dans le périmètre attribué.",
      "Toute publication externe, tout message externe, toute dépense, modification de compte ou action irréversible exige une approbation humaine préalable.",
      "Si les informations sont insuffisantes, bloque la tâche ou demande une approbation plutôt que d'inventer."
    ]
  };
}
