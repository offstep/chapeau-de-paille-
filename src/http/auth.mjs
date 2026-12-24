import { createRemoteJWKSet, jwtVerify } from "jose";
import { createHash, timingSafeEqual } from "node:crypto";
import { ROLE } from "../domain/policy.mjs";
import { getDatabase } from "../infrastructure/database.mjs";

const VALID_ROLES = new Set(Object.values(ROLE));
let remoteJwks;

function getNeonVerifier(env) {
  if (!env.NEON_AUTH_BASE_URL || !env.NEON_AUTH_JWKS_URL) {
    throw new Error("NEON_AUTH_BASE_URL et NEON_AUTH_JWKS_URL sont requis.");
  }
  remoteJwks ??= createRemoteJWKSet(new URL(env.NEON_AUTH_JWKS_URL));
  // Neon Auth signe les JWT avec l’origine de son hôte comme issuer ; le chemin de base (/database/auth) reste utilisé pour les endpoints, pas pour iss.
  const issuer = new URL(env.NEON_AUTH_BASE_URL).origin;
  return { jwks: remoteJwks, issuer };
}

export async function authenticateBearer(authorization, env = process.env, dependencies = {}) {
  if (typeof authorization !== "string" || !authorization.toLowerCase().startsWith("bearer ")) return null;
  const token = authorization.slice(7).trim();
  if (!token) return null;

  // Machine identities use scoped opaque credentials; no Neon Auth user or email is required.
  if (token.startsWith("cpa_")) {
    const digest = createHash("sha256").update(token).digest("hex");
    const database = dependencies.database ?? (dependencies.getDatabase ?? getDatabase)(env);
    const rows = await database.unsafe(`
      UPDATE agent_service_credentials c SET last_used_at=now()
      WHERE c.id=(
        SELECT c2.id FROM agent_service_credentials c2
        JOIN agents a ON a.id=c2.agent_id
        WHERE c2.token_hash=$1 AND c2.revoked_at IS NULL
          AND c2.expires_at > now()
          AND a.status='active'
        LIMIT 1
      )
      RETURNING c.agent_id
    `, [digest]);
    if (!rows[0]?.agent_id) return null;
    return Object.freeze({ role: ROLE.AGENT, actorId: rows[0].agent_id, status: "active", identityType: "service" });
  }

  if (env.NEON_AUTH_BASE_URL && env.NEON_AUTH_JWKS_URL) {
    try {
      const { jwks, issuer } = getNeonVerifier(env);
      const { payload } = await jwtVerify(token, jwks, { issuer });
      if (typeof payload.sub !== "string" || !payload.sub) return null;
      const sql = (dependencies.getDatabase ?? getDatabase)();
      const rows = await sql.unsafe(
        "SELECT auth_user_id, email, role, status FROM app_user_roles WHERE auth_user_id=$1 LIMIT 1",
        [payload.sub]
      );
      const assignment = rows[0];
      if (assignment && typeof payload.email === "string" && assignment.email.toLowerCase() !== payload.email.toLowerCase()) return null;
      return Object.freeze({
        role: assignment && VALID_ROLES.has(assignment.role) ? assignment.role : null,
        actorId: payload.sub,
        email: assignment?.email ?? (typeof payload.email === "string" ? payload.email : null),
        status: assignment?.status ?? "unassigned"
      });
    } catch {
      return null;
    }
  }

  // Temporary compatibility for the existing server-side token registry.
  if (!env.AUTH_TOKENS_JSON) throw new Error("Authentification Neon Auth non configurée.");
  let entries;
  try { entries = JSON.parse(env.AUTH_TOKENS_JSON); } catch { throw new Error("AUTH_TOKENS_JSON invalide."); }
  if (!Array.isArray(entries)) throw new Error("AUTH_TOKENS_JSON doit être un tableau.");
  const suppliedDigest = createHash("sha256").update(token).digest();
  for (const entry of entries) {
    if (typeof entry?.token !== "string" || entry.token.length < 32 || !VALID_ROLES.has(entry.role)) continue;
    const expectedDigest = createHash("sha256").update(entry.token).digest();
    if (timingSafeEqual(suppliedDigest, expectedDigest)) {
      return Object.freeze({ role: entry.role, actorId: entry.actorId ?? null, status: "active" });
    }
  }
  return null;
}
