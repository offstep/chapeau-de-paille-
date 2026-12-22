import { createHash, timingSafeEqual } from "node:crypto";
import { ROLE } from "../domain/policy.mjs";
import { getDatabase } from "../infrastructure/database.mjs";

const VALID_ROLES = new Set(Object.values(ROLE));

function getSupabaseConfig(env) {
  const baseUrl = env.SUPABASE_URL?.replace(/\/$/, "");
  const publishableKey = env.SUPABASE_PUBLISHABLE_KEY;
  if (!baseUrl || !publishableKey) {
    throw new Error("SUPABASE_URL et SUPABASE_PUBLISHABLE_KEY sont requis.");
  }
  return { baseUrl, publishableKey };
}

/**
 * Validate the bearer token against Supabase Auth itself. This supports both
 * asymmetric signing keys and legacy HS256 projects without exposing secrets.
 * The returned user claims are identity data only; app roles are always loaded
 * from the Neon application-role table.
 */
export async function authenticateBearer(authorization, env = process.env) {
  if (typeof authorization !== "string" || !authorization.toLowerCase().startsWith("bearer ")) return null;
  const token = authorization.slice(7).trim();
  if (!token) return null;

  // Isolated test adapter: never enabled in deployed environments.
  if (env.NODE_ENV === "test" && env.AUTH_TOKENS_JSON) {
    let entries;
    try { entries = JSON.parse(env.AUTH_TOKENS_JSON); } catch { throw new Error("AUTH_TOKENS_JSON invalide."); }
    if (!Array.isArray(entries)) throw new Error("AUTH_TOKENS_JSON doit être un tableau.");
    const supplied = createHash("sha256").update(token).digest();
    for (const entry of entries) {
      if (typeof entry?.token !== "string" || !VALID_ROLES.has(entry.role)) continue;
      const expected = createHash("sha256").update(entry.token).digest();
      if (timingSafeEqual(supplied, expected)) {
        return Object.freeze({ role: entry.role, actorId: entry.actorId ?? null, email: null, name: null, emailVerified: false, status: "active" });
      }
    }
    return null;
  }

  const { baseUrl, publishableKey } = getSupabaseConfig(env);
  let response;
  try {
    response = await fetch(baseUrl + "/auth/v1/user", {
      method: "GET",
      headers: {
        apikey: publishableKey,
        authorization: "Bearer " + token
      }
    });
  } catch {
    return null;
  }
  if (!response.ok) return null;

  const user = await response.json().catch(() => null);
  if (!user || typeof user.id !== "string" || !user.id) return null;
  const email = typeof user.email === "string" ? user.email.toLowerCase() : null;
  if (!email) return null;

  const sql = getDatabase();
  const rows = await sql.unsafe(
    "SELECT auth_user_id, email, role, status FROM app_user_roles WHERE auth_user_id=$1 LIMIT 1",
    [user.id]
  );
  const assignment = rows[0];
  if (assignment && assignment.email.toLowerCase() !== email) return null;

  const metadata = user.user_metadata && typeof user.user_metadata === "object" ? user.user_metadata : {};
  const nameValue = metadata.full_name ?? metadata.name ?? null;
  const name = typeof nameValue === "string" ? nameValue.trim().slice(0, 120) : null;

  return Object.freeze({
    role: assignment && VALID_ROLES.has(assignment.role) ? assignment.role : null,
    actorId: user.id,
    email,
    name,
    emailVerified: Boolean(user.email_confirmed_at),
    status: assignment?.status ?? "unassigned"
  });
}
