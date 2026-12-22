const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_PG_BIGINT = 9_223_372_036_854_775_807n;

function invalid(message) {
  throw Object.assign(new Error(message), { statusCode: 400 });
}

function validPgInteger(value, label) {
  if (!Number.isSafeInteger(value) || value < 0 || BigInt(value) > MAX_PG_BIGINT) {
    invalid(`${label} doit être un entier positif ou nul.`);
  }
  return value;
}

function evidence(value) {
  if (typeof value !== "string" || value.trim().length < 12 || value.trim().length > 1000) {
    invalid("Une preuve de rapprochement de 12 à 1 000 caractères est obligatoire.");
  }
  return value.trim();
}

export function validateReconciliationSettlement(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) invalid("Objet de rapprochement invalide.");
  const providerRequestId = body.providerRequestId;
  if (typeof providerRequestId !== "string" || providerRequestId.trim().length < 3 || providerRequestId.trim().length > 200) {
    invalid("La référence de requête fournisseur est obligatoire (3 à 200 caractères).");
  }
  return Object.freeze({
    inputTokens: validPgInteger(body.inputTokens, "inputTokens"),
    outputTokens: validPgInteger(body.outputTokens, "outputTokens"),
    inputCostMicroUsd: validPgInteger(body.inputCostMicroUsd, "inputCostMicroUsd"),
    outputCostMicroUsd: validPgInteger(body.outputCostMicroUsd, "outputCostMicroUsd"),
    providerRequestId: providerRequestId.trim(),
    evidence: evidence(body.evidence)
  });
}

export function validateReconciliationRelease(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) invalid("Objet de rapprochement invalide.");
  const allowedEvidenceTypes = ["provider_confirmed_not_processed", "operator_verified_no_charge"];
  if (!allowedEvidenceTypes.includes(body.evidenceType)) {
    invalid("evidenceType doit confirmer explicitement l'absence de traitement ou de facturation.");
  }
  return Object.freeze({ evidenceType: body.evidenceType, evidence: evidence(body.evidence) });
}

export function validateReconciliationList(url) {
  const rawAge = url.searchParams.get("olderThanMinutes");
  const rawLimit = url.searchParams.get("limit");
  const olderThanMinutes = rawAge === null ? 15 : Number(rawAge);
  const limit = rawLimit === null ? 100 : Number(rawLimit);
  if (!Number.isSafeInteger(olderThanMinutes) || olderThanMinutes < 1 || olderThanMinutes > 10080) {
    invalid("olderThanMinutes doit être compris entre 1 et 10 080.");
  }
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) {
    invalid("limit doit être compris entre 1 et 500.");
  }
  return { olderThanMinutes, limit };
}

export function validateReconciliationId(value) {
  if (typeof value !== "string" || !UUID.test(value)) invalid("Identifiant de réservation invalide.");
  return value;
}
