const CRITERIA = Object.freeze({
  marketDemand: 20,
  monetization: 15,
  recurringRevenue: 20,
  marginPotential: 15,
  acquisitionEase: 10,
  capitalEfficiency: 10,
  riskControl: 5,
  strategicFit: 5
});

const LABELS = Object.freeze({
  marketDemand: "Demande du marché",
  monetization: "Capacité de monétisation",
  recurringRevenue: "Récurrence des revenus",
  marginPotential: "Potentiel de marge",
  acquisitionEase: "Facilité d'acquisition client",
  capitalEfficiency: "Efficacité du capital",
  riskControl: "Maîtrise des risques",
  strategicFit: "Alignement stratégique"
});

function validateRatings(ratings) {
  if (!ratings || typeof ratings !== "object") {
    throw new TypeError("Une évaluation détaillée est obligatoire.");
  }

  for (const key of Object.keys(CRITERIA)) {
    const value = ratings[key];
    if (!Number.isFinite(value) || value < 0 || value > 5) {
      throw new RangeError(`La note ${LABELS[key]} doit être comprise entre 0 et 5.`);
    }
  }
}

export function evaluateOpportunity({ title, description, ratings, riskLevel = "medium" }) {
  if (!title?.trim() || !description?.trim()) {
    throw new Error("Le titre et la description de l'opportunité sont obligatoires.");
  }

  if (!["low", "medium", "high", "critical"].includes(riskLevel)) {
    throw new Error("Niveau de risque invalide.");
  }

  validateRatings(ratings);

  const breakdown = {};
  let score = 0;

  for (const [key, weight] of Object.entries(CRITERIA)) {
    const contribution = Number(((ratings[key] / 5) * weight).toFixed(2));
    breakdown[key] = {
      label: LABELS[key],
      rating: ratings[key],
      weight,
      contribution
    };
    score += contribution;
  }

  score = Number(score.toFixed(2));

  let recommendation = "reject";
  if (riskLevel === "critical") recommendation = "reject";
  else if (score >= 75) recommendation = "pilot";
  else if (score >= 55) recommendation = "investigate";

  return Object.freeze({
    title: title.trim(),
    description: description.trim(),
    score,
    breakdown: Object.freeze(breakdown),
    riskLevel,
    recommendation,
    requiresPresidentialDecision: recommendation === "pilot",
    evaluatedAt: new Date().toISOString()
  });
}

export const OPPORTUNITY_CRITERIA = CRITERIA;
