import test from "node:test";
import assert from "node:assert/strict";
import { encryptSecret, decryptSecret } from "../src/integrations/secret-vault.mjs";

const key = Buffer.alloc(32, 7).toString("base64");

test("vault encrypts and decrypts a secret without storing plaintext", () => {
  const secret = { apiKey: "private-token-value" };
  const encrypted = encryptSecret(secret, { INTEGRATION_VAULT_KEY: key });
  assert.equal(JSON.stringify(encrypted).includes(secret.apiKey), false);
  assert.deepEqual(decryptSecret({ ...encrypted, auth_tag: encrypted.authTag }, { INTEGRATION_VAULT_KEY: key }), secret);
});

test("vault rejects missing or malformed master keys", () => {
  assert.throws(() => encryptSecret({ token: "x" }, {}), /INTEGRATION_VAULT_KEY/);
  assert.throws(() => encryptSecret({ token: "x" }, { INTEGRATION_VAULT_KEY: "short" }), /32 octets/);
});

test("vault rejects ciphertext tampering", () => {
  const encrypted = encryptSecret({ token: "x" }, { INTEGRATION_VAULT_KEY: key });
  const tampered = { ...encrypted, ciphertext: Buffer.from("tampered").toString("base64"), auth_tag: encrypted.authTag };
  assert.throws(() => decryptSecret(tampered, { INTEGRATION_VAULT_KEY: key }));
});
