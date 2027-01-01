import { createHash } from "node:crypto";

const WINDOW_SECONDS = 60;
const MAX_ATTEMPTS = 8;

export async function enforceIntegrationRateLimit(sql, { actorId, connectionId, action }) {
  if (!actorId || !connectionId || !["test", "models", "direct"].includes(action)) {
    throw Object.assign(new Error("Contexte de limitation de fréquence invalide."), { statusCode: 400 });
  }
  const key = createHash("sha256")
    .update(["integration", String(actorId), String(connectionId), action].join(":"))
    .digest("hex");
  const rows = await sql.unsafe(
    `INSERT INTO integration_rate_limits (bucket_key, window_started_at, request_count)
     VALUES ($1, date_trunc('minute', now()), 1)
     ON CONFLICT (bucket_key) DO UPDATE SET
       request_count = CASE
         WHEN integration_rate_limits.window_started_at < date_trunc('minute', now()) THEN 1
         ELSE integration_rate_limits.request_count + 1
       END,
       window_started_at = date_trunc('minute', now()),
       updated_at = now()
     RETURNING request_count`,
    [key]
  );
  if (!rows[0] || Number(rows[0].request_count) > MAX_ATTEMPTS) {
    throw Object.assign(new Error("Trop de vérifications. Réessayez dans une minute."), {
      statusCode: 429,
      retryAfterSeconds: WINDOW_SECONDS
    });
  }
  return { limit: MAX_ATTEMPTS, remaining: Math.max(0, MAX_ATTEMPTS - Number(rows[0].request_count)), windowSeconds: WINDOW_SECONDS };
}
