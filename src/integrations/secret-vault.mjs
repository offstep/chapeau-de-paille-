import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function getKey(env = process.env) {
  const raw = env.INTEGRATION_VAULT_KEY;
  if (typeof raw !== "string" || !raw.trim()) {
    throw Object.assign(new Error("Coffre-fort indisponible : INTEGRATION_VAULT_KEY n'est pas configurée côté serveur."), { statusCode: 503 });
  }
  let key;
  if (/^[a-f0-9]{64}$/i.test(raw)) key = Buffer.from(raw, "hex");
  else {
    try { key = Buffer.from(raw, "base64"); } catch { key = Buffer.alloc(0); }
  }
  if (key.length !== 32) throw Object.assign(new Error("INTEGRATION_VAULT_KEY doit représenter exactement 32 octets (base64 ou hexadécimal)."), { statusCode: 503 });
  return key;
}

export function encryptSecret(value, env = process.env) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getKey(env), iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return { ciphertext: ciphertext.toString("base64"), iv: iv.toString("base64"), authTag: cipher.getAuthTag().toString("base64"), keyVersion: 1 };
}

export function decryptSecret(record, env = process.env) {
  const decipher = createDecipheriv("aes-256-gcm", getKey(env), Buffer.from(record.iv, "base64"));
  decipher.setAuthTag(Buffer.from(record.auth_tag ?? record.authTag, "base64"));
  const plaintext = Buffer.concat([decipher.update(Buffer.from(record.ciphertext, "base64")), decipher.final()]);
  return JSON.parse(plaintext.toString("utf8"));
}
