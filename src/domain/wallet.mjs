const TYPES = new Set(["deposit", "expense", "payment", "refund"]);
const CURRENCIES = new Set(["EUR", "USD", "XOF"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validateWalletRequest(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Une demande valide est requise.");
  if (!TYPES.has(input.requestType)) throw new Error("Type de demande invalide.");
  const amount = typeof input.amount === "number" ? String(input.amount) : input.amount;
  if (typeof amount !== "string" || !/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
    throw new Error("Le montant doit être positif et comporter au maximum deux décimales.");
  }
  const currency = String(input.currency ?? "").toUpperCase();
  if (!CURRENCIES.has(currency)) throw new Error("Devise non prise en charge.");
  if (typeof input.reason !== "string" || input.reason.trim().length < 8 || input.reason.trim().length > 1000) {
    throw new Error("Le motif doit contenir entre 8 et 1 000 caractères.");
  }
  if (input.beneficiary !== undefined && (typeof input.beneficiary !== "string" || input.beneficiary.length > 200)) {
    throw new Error("Bénéficiaire invalide.");
  }
  if (input.missionId !== undefined && input.missionId !== null && input.missionId !== "" && (typeof input.missionId !== "string" || !UUID.test(input.missionId))) {
    throw new Error("Identifiant de mission invalide.");
  }
  return Object.freeze({
    requestType: input.requestType, amount, currency, reason: input.reason.trim(),
    beneficiary: input.beneficiary?.trim() || null, paymentMethodId: input.paymentMethodId || null,
    missionId: input.missionId || null
  });
}

export function walletDirection(requestType) {
  if (requestType === "deposit" || requestType === "refund") return "credit";
  if (requestType === "expense" || requestType === "payment") return "debit";
  throw new Error("Type de mouvement financier inconnu.");
}
