import { evaluateOpportunity } from "./opportunity.mjs";

export const PROPOSAL_STATUS = Object.freeze({
  DRAFT: "draft",
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected",
  CANCELLED: "cancelled",
  EXECUTED: "executed"
});

export function prepareOpportunityProposal(input, actorRole) {
  if (!["premier_ministre", "president", "ministre"].includes(actorRole)) {
    throw new Error("Ce rôle ne peut pas soumettre une proposition stratégique.");
  }

  const evaluation = evaluateOpportunity(input);

  return Object.freeze({
    title: evaluation.title,
    description: evaluation.description,
    decisionType: "opportunity_pilot",
    status: PROPOSAL_STATUS.PENDING,
    payload: {
      evaluation,
      proposedBy: actorRole,
      recommendation: evaluation.recommendation,
      nextStep: evaluation.recommendation === "pilot"
        ? "Soumettre au Président pour validation du pilote et de son budget."
        : evaluation.recommendation === "investigate"
          ? "Demander une étude complémentaire sans engagement financier."
          : "Archiver ou rejeter l'opportunité."
    }
  });
}

export function createDailyBriefing({
  date = new Date().toISOString().slice(0, 10),
  opportunities = [],
  pendingDecisions = [],
  activeMissions = [],
  incidents = [],
  financialSummary = {}
}) {
  const rankedOpportunities = [...opportunities]
    .filter(item => Number.isFinite(Number(item.score)))
    .sort((a, b) => Number(b.score) - Number(a.score))
    .slice(0, 5);

  return Object.freeze({
    reportType: "daily",
    title: `Briefing quotidien du ${date}`,
    date,
    executiveSummary: [
      `${pendingDecisions.length} décision(s) attendent le Président.`,
      `${activeMissions.length} mission(s) sont actives.`,
      `${incidents.length} incident(s) nécessitent une attention.`,
      `${rankedOpportunities.length} opportunité(s) prioritaires sont présentées.`
    ].join(" "),
    priorities: rankedOpportunities,
    pendingDecisions,
    activeMissions,
    incidents,
    financialSummary,
    recommendations: incidents.length
      ? ["Traiter les incidents avant d'augmenter le volume des opérations."]
      : ["Maintenir les opérations rentables et examiner les décisions en attente."]
  });
}
