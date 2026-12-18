import { createHash, timingSafeEqual } from "node:crypto";
import { ROLE } from "../domain/policy.mjs";

const VALID_ROLES = new Set(Object.values(ROLE));

function readTokenRegistry(env) {
  if (!env.AUTH_TOKENS_JSON) {
    throw new Error("AUTH_TOKENS_JSON est absent de la configuration serveur.");
  }

  let entries;
  try {
    entries = JSON.parse(env.AUTH_TOKENS_JSON);
  } catch {
    throw new Error("AUTH_TOKENS_JSON doit contenir un tableau JSON valide.");
  }

  if (!Array.isArray(entries)) {
    throw new Error("AUTH_TOKENS_JSON doit être un tableau d'identités.");
  }

  for (const entry of entries) {
    if (typeof entry?.token !== "string" || entry.token.length < 32 || !VALID_ROLES.has(entry.role)) {
      throw new Error("Chaque identité doit avoir un jeton d'au moins 32 caractères et un rôle valide.");
    }
  }

  return entries;
}

export function authenticateBearer(authorization, env = process.env) {
  if (typeof authorization !== "string" || !authorization.startsWith("Bearer ")) {
    return null;
  }

  const suppliedToken = authorization.slice(7).trim();
  if (!suppliedToken) return null;

  const suppliedDigest = createHash("sha256").update(suppliedToken).digest();
  const entries = readTokenRegistry(env);

  for (const entry of entries) {
    const expectedDigest = createHash("sha256").update(entry.token).digest();
    if (timingSafeEqual(suppliedDigest, expectedDigest)) {
      return Object.freeze({
        role: entry.role,
        actorId: entry.actorId ?? null
      });
    }
  }

  return null;
}
