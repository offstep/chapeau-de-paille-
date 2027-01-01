/**
 * Server-side admission rule for APInex model tiers.
 *
 * The model record MUST come from the server-synchronized APInex catalogue;
 * never pass a client-supplied tier into this function. Budget, wallet balance,
 * project mandate and emergency-stop checks remain separate mandatory gates.
 */
export function evaluateApinexModelAccess({
  providerId,
  model,
  paidModelsEnabled = false,
  paidSpendingControlsReady = false
} = {}) {
  if (providerId !== "apinex") {
    return Object.freeze({ allowed: false, tier: null, reason: "provider_not_allowed" });
  }

  if (!model || typeof model !== "object" ||
      typeof model.id !== "string" || !model.id.trim() || model.id.length > 200 ||
      !["free", "paid"].includes(model.tier) || model.available !== true) {
    return Object.freeze({ allowed: false, tier: null, reason: "model_not_in_trusted_catalogue" });
  }

  if (model.tier === "free") {
    return Object.freeze({ allowed: true, tier: "free", reason: "free_model_allowed" });
  }

  if (paidModelsEnabled !== true) {
    return Object.freeze({ allowed: false, tier: "paid", reason: "paid_models_disabled" });
  }

  if (paidSpendingControlsReady !== true) {
    return Object.freeze({ allowed: false, tier: "paid", reason: "paid_spending_controls_unavailable" });
  }

  return Object.freeze({ allowed: true, tier: "paid", reason: "paid_models_authorized" });
}
