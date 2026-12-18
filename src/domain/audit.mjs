const REQUIRED_EVENT_FIELDS = ["actorRole", "action", "targetType", "targetId", "outcome"];

export function createAuditEvent(input, now = new Date().toISOString()) {
  for (const field of REQUIRED_EVENT_FIELDS) {
    if (!input?.[field]) {
      throw new Error(`Champ d'audit obligatoire manquant : ${field}`);
    }
  }

  return Object.freeze({
    id: input.id ?? crypto.randomUUID(),
    occurredAt: now,
    actorRole: input.actorRole,
    actorId: input.actorId ?? null,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId,
    outcome: input.outcome,
    reason: input.reason ?? null,
    metadata: Object.freeze({ ...(input.metadata ?? {}) })
  });
}

/** Retourne un nouveau journal ; ne modifie jamais le journal fourni. */
export function appendAuditEvent(events, event) {
  if (!Array.isArray(events)) {
    throw new TypeError("Le journal doit être un tableau.");
  }
  return [...events, event];
}
