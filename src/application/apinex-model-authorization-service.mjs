function requirePresident(actor) {
  if (actor?.role !== "president" || actor?.status !== "active" || typeof actor?.actorId !== "string" || !actor.actorId.trim()) {
    throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
  }
}

function validateEnabled(enabled) {
  if (typeof enabled !== "boolean") {
    throw Object.assign(new Error("Le statut d'autorisation doit être un booléen."), { statusCode: 400 });
  }
}

export async function getApinexPaidModelAuthorization({ database, actor } = {}) {
  requirePresident(actor);
  if (!database || typeof database.unsafe !== "function") throw new TypeError("Database client is required.");
  const rows = await database.unsafe(
    "SELECT paid_models_enabled, updated_by, updated_at FROM apinex_model_authorization WHERE singleton=true LIMIT 1"
  );
  return {
    enabled: rows[0]?.paid_models_enabled === true,
    updatedBy: rows[0]?.updated_by ?? null,
    updatedAt: rows[0]?.updated_at ?? null
  };
}

export async function setApinexPaidModelAuthorization({ database, actor, enabled } = {}) {
  requirePresident(actor);
  validateEnabled(enabled);
  if (!database || typeof database.begin !== "function") throw new TypeError("Transactional database client is required.");

  return database.begin(async transaction => {
    const rows = await transaction.unsafe(
      `INSERT INTO apinex_model_authorization(singleton,paid_models_enabled,updated_by)
       VALUES(true,$1,$2)
       ON CONFLICT(singleton) DO UPDATE SET
         paid_models_enabled=EXCLUDED.paid_models_enabled,
         updated_by=EXCLUDED.updated_by,
         updated_at=now()
       RETURNING paid_models_enabled,updated_by,updated_at`,
      [enabled, actor.actorId]
    );
    const saved = rows[0];
    if (!saved) throw new Error("La persistance de l'autorisation APInex n'a pas confirmé l'enregistrement.");
    await transaction.unsafe(
      `INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state)
       VALUES('president',$1,'apinex.paid_models.authorization_toggled','apinex_model_authorization','global',$2::jsonb)`,
      [actor.actorId, JSON.stringify({ enabled: saved.paid_models_enabled === true })]
    );
    return {
      enabled: saved.paid_models_enabled === true,
      updatedBy: saved.updated_by,
      updatedAt: saved.updated_at
    };
  });
}
