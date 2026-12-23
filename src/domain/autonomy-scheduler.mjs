const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function createProactiveCycleIdempotencyKey({ poleId, scheduledFor }) {
  if (!UUID.test(String(poleId ?? ""))) throw new TypeError("poleId invalide.");
  const date = scheduledFor instanceof Date ? scheduledFor : new Date(scheduledFor);
  if (!Number.isFinite(date.getTime())) throw new TypeError("scheduledFor invalide.");
  return `proactive:${poleId}:${date.toISOString()}`;
}

export function calculateNextCycleAt({ scheduledFor, cadenceMinutes, now = new Date() }) {
  const scheduled = scheduledFor instanceof Date ? scheduledFor : new Date(scheduledFor);
  const current = now instanceof Date ? now : new Date(now);
  const cadence = Number(cadenceMinutes);
  if (!Number.isFinite(scheduled.getTime()) || !Number.isFinite(current.getTime())) throw new TypeError("Date de cycle invalide.");
  if (!Number.isInteger(cadence) || cadence < 60 || cadence > 10080) throw new RangeError("La cadence doit être comprise entre 60 et 10 080 minutes.");
  const interval = cadence * 60_000;
  return new Date(Math.max(scheduled.getTime() + interval, current.getTime() + interval));
}

export function normalizeLeaseSeconds(value) {
  const seconds = Number(value);
  if (!Number.isInteger(seconds)) return 120;
  return Math.max(30, Math.min(900, seconds));
}

export function normalizeCycleBatchSize(value) {
  const count = Number(value);
  if (!Number.isInteger(count)) return 10;
  return Math.max(1, Math.min(50, count));
}


const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function createProactiveDirectorAssignment({ poleId, poleName, directorAgentId, mandate, objectives = [], scheduledFor } = {}) {
  if (!UUID.test(String(poleId ?? ""))) throw new TypeError("poleId invalide.");
  if (!UUID.test(String(directorAgentId ?? ""))) throw new TypeError("directorAgentId invalide.");
  const date = new Date(scheduledFor);
  if (!Number.isFinite(date.getTime())) throw new TypeError("scheduledFor invalide.");
  const safeObjectives = Array.isArray(objectives)
    ? objectives.slice(0,20).map(value => typeof value === "string" ? value.slice(0,500) : JSON.stringify(value).slice(0,500))
    : [];
  const objective = [
    "Cycle proactif du pôle. Analyse le mandat et les objectifs, les missions et tâches en cours, les résultats récents et les blocages.",
    "Identifie une action utile, limitée et autorisée. Travaille seul si cela suffit ; sinon délègue uniquement les sous-tâches nécessaires à des collaborateurs actifs du pôle.",
    "Ne réalise aucune action externe, dépense, publication, modification de compte ou opération irréversible sans approbation humaine explicite.",
    `Mandat : ${String(mandate ?? "").slice(0,3000)}`,
    `Objectifs : ${JSON.stringify(safeObjectives).slice(0,5000)}`
  ].join("\\n\\n");
  return {
    title: `Cycle proactif — ${String(poleName ?? "Pôle").trim().slice(0,140)}`,
    objective,
    priority: "normal",
    requiredCapabilities: [],
    assignmentRationale: {
      role: "pole_director",
      trigger: "scheduled_proactive_cycle",
      scheduledFor: date.toISOString(),
      nextStep: "analyze_mandate_and_delegate"
    }
  };
}
