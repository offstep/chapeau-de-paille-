import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { authenticateBearer } from "../src/http/auth.mjs";
import { closeDatabase, getDatabase } from "../src/infrastructure/database.mjs";

const databaseUrl = process.env.TEST_DATABASE_URL;

test("identités de service : intégration PostgreSQL (validité, expiration, révocation, inconnue, agent inactif)", {
  skip: !databaseUrl ? "TEST_DATABASE_URL absent : test réservé à une base PostgreSQL de validation isolée" : false
}, async () => {
  const previousDatabaseUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = databaseUrl;
  const sql = getDatabase();
  const activeAgentId = randomUUID();
  const inactiveAgentId = randomUUID();
  const tokens = {
    valid: `cpa_${randomBytes(32).toString("base64url")}`,
    expired: `cpa_${randomBytes(32).toString("base64url")}`,
    revoked: `cpa_${randomBytes(32).toString("base64url")}`,
    inactive: `cpa_${randomBytes(32).toString("base64url")}`
  };
  const hash = token => createHash("sha256").update(token).digest("hex");
  const insertCredential = (agentId, token, options = {}) => sql.unsafe(
    `INSERT INTO agent_service_credentials
      (agent_id,token_hash,token_prefix,label,created_by,created_at,expires_at,revoked_at)
     VALUES ($1,$2,$3,'integration-test','test-suite',$4,$5,$6)`,
    [
      agentId,
      hash(token),
      token.slice(0, 12),
      options.createdAt ?? new Date(Date.now() - 60_000),
      options.expiresAt ?? new Date(Date.now() + 90 * 24 * 60 * 60_000),
      options.revokedAt ?? null
    ]
  );

  try {
    await sql.unsafe(
      "INSERT INTO agents(id,name,role,status) VALUES ($1,'service-auth-integration-active','agent','active'),($2,'service-auth-integration-paused','agent','paused')",
      [activeAgentId, inactiveAgentId]
    );
    await insertCredential(activeAgentId, tokens.valid, { expiresAt: new Date(Date.now() + 60_000) });
    await insertCredential(activeAgentId, tokens.expired, {
      createdAt: new Date(Date.now() - 120_000),
      expiresAt: new Date(Date.now() - 60_000)
    });
    await insertCredential(activeAgentId, tokens.revoked, { revokedAt: new Date() });
    await insertCredential(inactiveAgentId, tokens.inactive);

    const validActor = await authenticateBearer(`Bearer ${tokens.valid}`, process.env);
    assert.deepEqual(validActor, {
      role: "agent",
      actorId: activeAgentId,
      status: "active",
      identityType: "service"
    });
    const lastUsed = await sql.unsafe(
      "SELECT last_used_at FROM agent_service_credentials WHERE token_hash=$1",
      [hash(tokens.valid)]
    );
    assert.ok(lastUsed[0]?.last_used_at, "last_used_at doit être actualisé pour un token valide");

    assert.equal(await authenticateBearer(`Bearer ${tokens.expired}`, process.env), null, "un token expiré doit être refusé");
    assert.equal(await authenticateBearer(`Bearer ${tokens.revoked}`, process.env), null, "un token révoqué doit être refusé");
    assert.equal(await authenticateBearer(`Bearer cpa_${randomBytes(32).toString("base64url")}`, process.env), null, "un token inconnu doit être refusé");
    assert.equal(await authenticateBearer(`Bearer ${tokens.inactive}`, process.env), null, "un token lié à un agent inactif doit être refusé");
  } finally {
    await sql.unsafe("DELETE FROM agent_service_credentials WHERE agent_id = ANY($1::uuid[])", [[activeAgentId, inactiveAgentId]]);
    await sql.unsafe("DELETE FROM agents WHERE id = ANY($1::uuid[])", [[activeAgentId, inactiveAgentId]]);
    await closeDatabase();
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
  }
});
