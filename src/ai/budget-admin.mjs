const MAX_MONTHLY_MICRO_USD = 1_000_000_000_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function invalid(message) {
  throw Object.assign(new Error(message), { statusCode: 400 });
}

export function validateGlobalAiBudget(body) {
  if (typeof body?.enabled !== "boolean") invalid("Le champ enabled doit être booléen.");
  if (!Number.isSafeInteger(body.monthlyLimitMicroUsd) || body.monthlyLimitMicroUsd < 0 || body.monthlyLimitMicroUsd > MAX_MONTHLY_MICRO_USD) {
    invalid("Le plafond mensuel global doit être un entier en micro-USD compris entre 0 et 1 000 000 000 000.");
  }
  if (body.enabled && body.monthlyLimitMicroUsd < 1) invalid("Un budget activé doit avoir un plafond supérieur à zéro.");
  return { enabled: body.enabled, monthlyLimitMicroUsd: body.monthlyLimitMicroUsd };
}

export function validateAgentAiBudget(body, pricedModels = []) {
  if (typeof body?.enabled !== "boolean") invalid("Le champ enabled doit être booléen.");
  if (!Number.isSafeInteger(body.monthlyLimitMicroUsd) || body.monthlyLimitMicroUsd < 0 || body.monthlyLimitMicroUsd > MAX_MONTHLY_MICRO_USD) {
    invalid("Le plafond mensuel de l'agent doit être un entier en micro-USD compris entre 0 et 1 000 000 000 000.");
  }
  if (body.enabled && body.monthlyLimitMicroUsd < 1) invalid("Un budget activé doit avoir un plafond supérieur à zéro.");
  if (!Array.isArray(body.allowedModels) || body.allowedModels.length > 30) invalid("allowedModels doit être une liste de 30 modèles maximum.");
  const models = [...new Set(body.allowedModels)];
  if (models.length !== body.allowedModels.length || models.some(model => typeof model !== "string" || !model.trim() || model.length > 160)) {
    invalid("La liste des modèles contient une valeur invalide ou un doublon.");
  }
  if (body.enabled && models.length === 0) invalid("Un agent activé doit avoir au moins un modèle autorisé.");
  if (body.enabled && pricedModels.length === 0) invalid("La tarification serveur des modèles doit être configurée avant d’activer un agent.");
  if (models.some(model => !pricedModels.includes(model))) invalid("Un modèle autorisé ne possède pas de tarification serveur.");
  return { enabled: body.enabled, monthlyLimitMicroUsd: body.monthlyLimitMicroUsd, allowedModels: models };
}

export function validateAiIdentity(body) {
  if (typeof body?.authUserId !== "string" || !body.authUserId.trim() || body.authUserId.length > 200) invalid("Identifiant Neon Auth invalide.");
  if (typeof body?.agentId !== "string" || !UUID.test(body.agentId)) invalid("Identifiant d'agent invalide.");
  const status = body.status ?? "active";
  if (!["active", "suspended"].includes(status)) invalid("Statut de liaison invalide.");
  return { authUserId: body.authUserId.trim(), agentId: body.agentId, status };
}
