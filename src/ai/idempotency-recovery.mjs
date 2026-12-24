const MAX_AGE_MINUTES = 10080;
const MAX_LIMIT = 500;

function invalid(message) {
  throw Object.assign(new Error(message), { statusCode: 400 });
}

export function validateIdempotencyRecoveryList(url) {
  const rawAge = url.searchParams.get("olderThanMinutes");
  const rawLimit = url.searchParams.get("limit");
  const olderThanMinutes = rawAge === null ? 15 : Number(rawAge);
  const limit = rawLimit === null ? 100 : Number(rawLimit);
  if (!Number.isSafeInteger(olderThanMinutes) || olderThanMinutes < 1 || olderThanMinutes > MAX_AGE_MINUTES) {
    invalid("olderThanMinutes doit être compris entre 1 et 10 080.");
  }
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    invalid("limit doit être compris entre 1 et 500.");
  }
  return { olderThanMinutes, limit };
}

/**
 * Explicit President-triggered crash recovery. Rows are locked with
 * SKIP LOCKED so concurrent operators/workers cannot recover the same row.
 * No budget is released and no provider request is ever re-dispatched.
 */
export async function recoverStaleInferenceRequests(database, {
  olderThanMinutes, limit, presidentId
}) {
  if (!database || typeof database.begin !== "function") throw new Error("Transactional database client unavailable.");
  if (typeof presidentId !== "string" || !presidentId) throw Object.assign(new Error("Identité du Président requise."), { statusCode: 403 });

  return database.begin(async transaction => {
    const candidates = await transaction.unsafe(`
      SELECT id,agent_id,reservation_id,status,updated_at
      FROM ai_inference_idempotency
      WHERE status='processing'
        AND updated_at <= now()-($1::int * interval '1 minute')
      ORDER BY updated_at ASC,id ASC
      FOR UPDATE SKIP LOCKED
      LIMIT $2::int
    `, [olderThanMinutes,limit]);

    const recovered = [];
    for (const candidate of candidates) {
      const nextStatus = candidate.reservation_id ? "ambiguous" : "failed";
      const reason = candidate.reservation_id
        ? "stale_processing_with_reservation"
        : "stale_processing_without_reservation";
      const updated = await transaction.unsafe(`
        UPDATE ai_inference_idempotency
        SET status=$2,error_code=$3,updated_at=now()
        WHERE id=$1 AND status='processing'
        RETURNING id,agent_id,reservation_id,status,error_code,updated_at
      `, [candidate.id,nextStatus,reason]);
      if (!updated[0]) throw new Error("Idempotency recovery lost its row lock invariant.");
      await transaction.unsafe(`
        INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,before_state,after_state,metadata)
        VALUES('president',$1,'ai_inference.idempotency.recovered','ai_inference_idempotency',$2,$3::jsonb,$4::jsonb,$5::jsonb)
      `, [
        presidentId,candidate.id,
        JSON.stringify({status:"processing",reservationId:candidate.reservation_id}),
        JSON.stringify({status:nextStatus,reservationId:candidate.reservation_id}),
        JSON.stringify({reason,automaticProviderRetry:false,budgetReleased:false})
      ]);
      recovered.push(updated[0]);
    }
    return recovered;
  });
}
