import { validateProviderId } from "./provider-registry.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const COMPLEXITIES = new Set(["low","medium","high","critical"]);
const METHODS = new Set(["human_review","automated_rule","independent_model","customer_feedback"]);
const PROVIDERS = new Set(["openai","anthropic","xai"]);

function invalid(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}
function boundedText(value, name, min = 1, max = 1000) {
  if (typeof value !== "string" || value.trim().length < min || value.length > max) invalid(`${name} invalide.`);
  return value.trim();
}
function optionalUuid(value, name) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || !UUID.test(value)) invalid(`${name} invalide.`);
  return value;
}
function numericScore(value, name) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100) invalid(`${name} doit être compris entre 0 et 100.`);
  return Math.round(value * 100) / 100;
}

export function validateLabDateRange(query = {}, now = new Date()) {
  const preset = query.period ?? "30";
  let from;
  let to;
  if (["7","30","90"].includes(String(preset))) {
    to = new Date(now);
    from = new Date(to.getTime() - Number(preset) * 24 * 60 * 60 * 1000);
  } else {
    if (preset !== "custom" && (query.from || query.to)) invalid("Période personnalisée invalide.");
    if (preset !== "custom") invalid("La période doit être 7, 30, 90 ou custom.");
    from = new Date(query.from);
    to = new Date(query.to);
    if (!query.from || !query.to || !Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime())) invalid("Les dates from et to sont obligatoires et doivent être valides.");
    if (to <= from) invalid("La date de fin doit être postérieure à la date de début.");
    if (to.getTime() - from.getTime() > 366 * 24 * 60 * 60 * 1000) invalid("La période personnalisée ne peut pas dépasser 366 jours.");
  }
  return Object.freeze({ from: from.toISOString(), to: to.toISOString(), period: String(preset) });
}

export function validateEvaluation(body, evaluatorId) {
  const provider = validateProviderId(body?.provider);
  const model = boundedText(body?.model, "Modèle", 1, 160);
  const missionId = optionalUuid(body?.missionId, "Mission");
  if (!missionId) invalid("Une mission est obligatoire pour évaluer un modèle.");
  const completionStatus = body.completionStatus ?? "unknown";
  if (!["completed","partial","failed","unknown"].includes(completionStatus)) invalid("Statut d'achèvement invalide.");
  const complexity = body.missionComplexity ?? null;
  if (complexity !== null && !COMPLEXITIES.has(complexity)) invalid("Complexité de mission invalide.");
  const method = body.evaluationMethod;
  if (!METHODS.has(method)) invalid("Méthode d'évaluation invalide.");
  const humanInterventionCount = body.humanInterventionCount === undefined || body.humanInterventionCount === null ? null : body.humanInterventionCount;
  if (humanInterventionCount !== null && (!Number.isSafeInteger(humanInterventionCount) || humanInterventionCount < 0 || humanInterventionCount > 10000)) invalid("Nombre d'interventions humaines invalide.");
  const autonomyScore = numericScore(body.autonomyScore, "Score d'autonomie");
  const qualityScore = numericScore(body.qualityScore, "Score qualité");
  const reliabilityScore = numericScore(body.reliabilityScore, "Score fiabilité");
  if (autonomyScore === 100 && humanInterventionCount !== 0) invalid("Une autonomie de 100 % exige la confirmation de zéro intervention humaine.");
  const evidenceReference = body.evidenceReference ? boundedText(body.evidenceReference, "Référence de preuve", 4, 1000) : null;
  const hasEvaluationData = qualityScore !== null || reliabilityScore !== null || autonomyScore !== null || completionStatus !== "unknown" || humanInterventionCount !== null;
  if (hasEvaluationData && !evidenceReference) invalid("Une référence de preuve est obligatoire dès qu'une évaluation contient un score ou un résultat.");
  return Object.freeze({
    missionId, agentId: optionalUuid(body.agentId, "Agent"), provider, model,
    missionCategory: body.missionCategory ? boundedText(body.missionCategory, "Catégorie", 1, 120).toLowerCase() : null,
    missionComplexity: complexity,
    qualityScore,
    completionStatus,
    reliabilityScore,
    humanInterventionCount, autonomyScore,
    evaluatorId: boundedText(evaluatorId, "Évaluateur", 1, 200),
    evaluationMethod: method,
    evidenceReference,
    notes: body.notes ? boundedText(body.notes, "Notes", 1, 4000) : null
  });
}

export function validateDecisionProposal(body, actor) {
  const provider = validateProviderId(body?.provider);
  const model = boundedText(body?.model, "Modèle", 1, 160);
  const title = boundedText(body?.title, "Titre", 1, 240);
  const rationale = boundedText(body?.rationale, "Justification", 8, 5000);
  const riskLevel = body.riskLevel ?? "medium";
  if (!["low","medium","high","critical"].includes(riskLevel)) invalid("Niveau de risque invalide.");
  const rawEvidence = body.evidence ?? [];
  if (!Array.isArray(rawEvidence) || rawEvidence.length > 30) invalid("Les preuves doivent être une liste de 30 éléments maximum.");
  const evidence = rawEvidence.map((item,index)=>boundedText(item,"Preuve "+(index+1),4,1000));
  if (["high","critical"].includes(riskLevel) && evidence.length===0) invalid("Une décision à risque élevé ou critique exige au moins une preuve.");
  const decisionType = boundedText(body.decisionType, "Type de décision", 1, 120);
  const missionId = optionalUuid(body.missionId, "Mission");
  const linkedDecisionId = optionalUuid(body.linkedDecisionId, "Décision liée");
  const proposedByAgentId = optionalUuid(body.proposedByAgentId, "Agent proposant");
  const executedByAgentId = optionalUuid(body.executedByAgentId, "Agent exécutant");
  if (actor?.identityType === "service" && proposedByAgentId && proposedByAgentId !== actor.actorId) invalid("Un agent ne peut pas proposer au nom d'un autre agent.", 403);
  if (actor?.identityType === "service" && executedByAgentId && executedByAgentId !== actor.actorId) invalid("Un agent ne peut pas désigner un autre agent comme exécutant.",403);
  if (actor?.role !== "president" && body.approvalRequired === false) invalid("Seul le Président peut déclarer une décision dispensée d'approbation.",403);
  if (["high","critical"].includes(riskLevel) && body.approvalRequired === false) invalid("Une décision à risque élevé ou critique exige une approbation présidentielle.",403);
  return Object.freeze({
    missionId, linkedDecisionId, provider, model,
    proposedByAgentId: proposedByAgentId ?? (actor?.identityType === "service" ? actor.actorId : null),
    executedByAgentId, decisionType, title, rationale, evidence, riskLevel,
    approvalRequired: body.approvalRequired !== false,
    approvalStatus: body.approvalRequired === false ? "not_required" : "pending",
    executionStatus: "proposed",
    createdBy: boundedText(actor?.actorId, "Auteur", 1, 200),
    idempotencyKey: body.idempotencyKey ? boundedText(body.idempotencyKey, "Clé d'idempotence", 8, 200) : null
  });
}

export function validateDecisionOutcome(current, body, actor) {
  if (actor?.role !== "president" || actor?.status !== "active") invalid("Seul un Président actif peut valider l'issue d'une décision.", 403);
  if (!current) invalid("Décision IA introuvable.", 404);
  const approvalStatus = body.approvalStatus ?? current.approval_status;
  const executionStatus = body.executionStatus ?? current.execution_status;
  const outcomeStatus = body.outcomeStatus ?? current.outcome_status;
  if (!["pending","approved","rejected","not_required"].includes(approvalStatus)) invalid("Statut d'approbation invalide.");
  if (!["proposed","approved","rejected","executed","failed","not_executed"].includes(executionStatus)) invalid("Statut d'exécution invalide.");
  if (!["unknown","success","partial","failure"].includes(outcomeStatus)) invalid("Issue de décision invalide.");
  if (current.approval_required && ["approved","executed"].includes(executionStatus) && approvalStatus !== "approved") invalid("Une décision réservée ne peut être approuvée ou exécutée sans approbation présidentielle.");
  if (!current.approval_required && approvalStatus !== "not_required") invalid("Cette décision ne requiert pas d'approbation.");
  if (executionStatus === "executed" && outcomeStatus === "unknown") invalid("Une décision exécutée doit avoir une issue renseignée.");
  if (["success","partial","failure"].includes(outcomeStatus) && !["executed","failed"].includes(executionStatus)) invalid("Une issue ne peut être enregistrée qu'après exécution ou échec.");
  if (current.execution_status === "executed" && executionStatus !== "executed") invalid("Une exécution confirmée ne peut pas être annulée dans le registre; créez une nouvelle décision corrective.");
  return Object.freeze({
    approvalStatus, executionStatus, outcomeStatus,
    outcomeSummary: body.outcomeSummary ? boundedText(body.outcomeSummary, "Résumé du résultat", 1, 4000) : null,
    outcomeMetrics: body.outcomeMetrics && typeof body.outcomeMetrics === "object" && !Array.isArray(body.outcomeMetrics) ? body.outcomeMetrics : {},
    approvedBy: approvalStatus === "approved" ? boundedText(actor.actorId, "Président", 1, 200) : current.approved_by,
    approvedAt: approvalStatus === "approved" ? new Date().toISOString() : current.approved_at,
    executedAt: executionStatus === "executed" ? new Date().toISOString() : current.executed_at,
    updatedBy: boundedText(actor.actorId, "Président", 1, 200)
  });
}

export function validateAttribution(body, actor) {
  if (actor?.role !== "president" || actor?.status !== "active") invalid("Seul un Président actif peut soumettre ou valider une attribution financière.", 403);
  const missionId = optionalUuid(body?.missionId, "Mission");
  if (!missionId) invalid("Une mission est obligatoire.");
  const provider = validateProviderId(body.provider);
  const model = boundedText(body.model, "Modèle", 1, 160);
  const attributionType = body.attributionType;
  if (!["direct","influenced"].includes(attributionType)) invalid("Type d'attribution invalide.");
  const allocationShare = body.allocationShare ?? 0;
  if (typeof allocationShare !== "number" || !Number.isFinite(allocationShare) || allocationShare < 0 || allocationShare > 1) invalid("Part d'attribution invalide.");
  if (attributionType === "direct" && allocationShare <= 0) invalid("Une attribution directe doit avoir une part supérieure à zéro.");
  if (attributionType === "influenced" && allocationShare !== 0) invalid("Une influence indirecte ne peut pas porter de part financière.");
  const status = body.status ?? "proposed";
  if (!["proposed","verified","rejected"].includes(status)) invalid("Statut d'attribution invalide.");
  if (status === "verified" && !body.evidenceReference) invalid("Une preuve vérifiable est obligatoire.");
  return Object.freeze({
    missionId, provider, model, attributionType, allocationShare,
    status, evidenceReference: boundedText(body.evidenceReference, "Preuve", 4, 1000),
    rationale: boundedText(body.rationale, "Justification", 8, 2000),
    createdBy: boundedText(actor.actorId, "Auteur", 1, 200),
    approvedBy: status === "verified" ? boundedText(actor.actorId, "Président", 1, 200) : null,
    approvedAt: status === "verified" ? new Date().toISOString() : null
  });
}

export function calculateAttributedFinancials({ revenue = 0, directExpenses = 0, aiCostUsd = 0, allocationShare = 0, attributionType = "direct", currency = "USD" }) {
  for (const [name, value] of Object.entries({ revenue, directExpenses, aiCostUsd, allocationShare })) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) invalid(`${name} doit être un nombre positif ou nul.`);
  }
  if (allocationShare > 1) invalid("La part d'attribution ne peut pas dépasser 100 %.");
  if (attributionType === "influenced") {
    return Object.freeze({ currency, revenueAttributed: 0, directExpensesAttributed: 0, aiCostUsd, attributedProfit: null, margin: null, aiRoi: null, financiallyAttributed: false, reason: "influenced_only" });
  }
  if (currency !== "USD") {
    return Object.freeze({ currency, revenueAttributed: revenue * allocationShare, directExpensesAttributed: directExpenses * allocationShare, aiCostUsd, attributedProfit: null, margin: null, aiRoi: null, financiallyAttributed: false, reason: "currency_conversion_required" });
  }
  const revenueAttributed = revenue * allocationShare;
  const directExpensesAttributed = directExpenses * allocationShare;
  const attributedProfit = revenueAttributed - directExpensesAttributed - aiCostUsd;
  return Object.freeze({
    currency, revenueAttributed, directExpensesAttributed, aiCostUsd, attributedProfit,
    margin: revenueAttributed > 0 ? attributedProfit / revenueAttributed : null,
    aiRoi: aiCostUsd > 0 ? attributedProfit / aiCostUsd : null,
    financiallyAttributed: true, reason: null
  });
}
