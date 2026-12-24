import { createHash } from "node:crypto";

const KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, stableValue(value[key])]));
  }
  return value;
}

export function validateIdempotencyKey(value) {
  if (typeof value !== "string" || !KEY_PATTERN.test(value)) {
    throw Object.assign(new Error("Une clé Idempotency-Key de 8 à 128 caractères alphanumériques ou . _ : - est obligatoire."), { statusCode: 400 });
  }
  return value;
}

export function hashInferenceRequest({ model, input, maxOutputTokens, missionId }) {
  let serialized;
  try {
    serialized = JSON.stringify(stableValue({ model, input, maxOutputTokens, missionId: missionId ?? null }));
  } catch {
    throw Object.assign(new Error("Impossible de calculer l'empreinte de la requête IA."), { statusCode: 400 });
  }
  return createHash("sha256").update(serialized).digest("hex");
}

/**
 * Claims a durable per-agent key. A duplicate completed request replays its
 * stored response; all other duplicates are rejected without provider dispatch.
 */
export async function claimInferenceRequest(database, { agentId, idempotencyKey, requestHash }) {
  if (!database || typeof database.begin !== "function") throw new Error("Transactional database client unavailable.");
  return database.begin(async transaction => {
    const inserted = await transaction.unsafe(`
      INSERT INTO ai_inference_idempotency(agent_id,idempotency_key,request_hash)
      VALUES($1,$2,$3)
      ON CONFLICT(agent_id,idempotency_key) DO NOTHING
      RETURNING id,status
    `, [agentId,idempotencyKey,requestHash]);
    if (inserted[0]) return { kind: "claimed", id: inserted[0].id };

    const rows = await transaction.unsafe(`
      SELECT id,request_hash,status,reservation_id,response_json,provider_request_id
      FROM ai_inference_idempotency
      WHERE agent_id=$1 AND idempotency_key=$2
      FOR UPDATE
    `, [agentId,idempotencyKey]);
    const existing = rows[0];
    if (!existing) throw Object.assign(new Error("État d'idempotence indisponible ; réessayez avec la même clé."), { statusCode: 503 });
    if (existing.request_hash !== requestHash) {
      throw Object.assign(new Error("Cette clé d'idempotence a déjà été utilisée avec un contenu différent."), { statusCode: 409 });
    }
    if (existing.status === "completed") return { kind: "replay", response: existing.response_json };
    throw Object.assign(new Error(
      existing.status === "ambiguous"
        ? "Résultat IA incertain : cette clé ne sera pas relancée. Une réconciliation est nécessaire."
        : existing.status === "failed"
          ? "Cette requête a déjà échoué avec cette clé. Utilisez une nouvelle clé pour une nouvelle tentative."
          : "Cette requête est déjà en cours. Réutilisez la même clé après vérification de son état."
    ), {
      statusCode: 409,
      idempotencyRequestId: existing.id,
      reservationId: existing.reservation_id ?? undefined,
      providerRequestId: existing.provider_request_id ?? undefined
    });
  });
}

export async function attachInferenceReservation(database, id, reservationId) {
  const rows = await database.unsafe(`
    UPDATE ai_inference_idempotency
    SET reservation_id=$2,updated_at=now()
    WHERE id=$1 AND status='processing' AND reservation_id IS NULL
    RETURNING id
  `, [id,reservationId]);
  if (!rows[0]) throw new Error("Could not attach budget reservation to the active idempotency claim.");
}

export async function finishInferenceRequest(database, id, { response, providerRequestId }) {
  const rows = await database.unsafe(`
    UPDATE ai_inference_idempotency
    SET status='completed',response_json=$2::jsonb,provider_request_id=$3,
        completed_at=now(),updated_at=now(),error_code=NULL
    WHERE id=$1 AND status IN ('processing','ambiguous')
    RETURNING id
  `, [id,JSON.stringify(response),providerRequestId ?? null]);
  if (!rows[0]) throw new Error("Could not persist completed idempotency result.");
}

export async function markInferenceRequest(database, id, status, errorCode = null) {
  if (!["failed","ambiguous"].includes(status)) throw new Error("Invalid idempotency terminal state.");
  await database.unsafe(`
    UPDATE ai_inference_idempotency
    SET status=$2,error_code=$3,updated_at=now()
    WHERE id=$1 AND status='processing'
  `, [id,status,typeof errorCode === "string" ? errorCode.slice(0,100) : null]);
}
