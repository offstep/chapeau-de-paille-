import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "./api";
import { createHttpApi, setTokenProvider } from "./http";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  setTokenProvider(async () => null);
});

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } });
}

test("ajoute le JWT Neon Auth en Bearer sur les appels API", async () => {
  let request: { url: string; authorization: string | null } | undefined;
  setTokenProvider(async () => "neon-jwt-test");
  globalThis.fetch = async (input, init) => {
    request = { url: String(input), authorization: new Headers(init?.headers).get("authorization") };
    return json({ decisions: [] });
  };
  await createHttpApi("https://api.example.com/").decisions.list();
  assert.equal(request?.url, "https://api.example.com/api/decisions");
  assert.equal(request?.authorization, "Bearer neon-jwt-test");
});

test("n'envoie aucun faux jeton quand aucune session n'existe", async () => {
  let authorization: string | null = "not-checked";
  setTokenProvider(async () => null);
  globalThis.fetch = async (_input, init) => {
    authorization = new Headers(init?.headers).get("authorization");
    return json({ error: "Authentification requise." }, 401);
  };
  await assert.rejects(createHttpApi("https://api.example.com").decisions.list(),
    error => error instanceof ApiError && error.code === "unauthorized");
  assert.equal(authorization, null);
});

test("convertit 403, 404 et 5xx en erreurs métier explicites", async () => {
  const api = createHttpApi("https://api.example.com");
  globalThis.fetch = async () => json({ error: "Refusé" }, 403);
  await assert.rejects(api.decisions.list(), error => error instanceof ApiError && error.code === "forbidden");
  globalThis.fetch = async () => json({ error: "Missing" }, 404);
  await assert.rejects(api.decisions.list(), error => error instanceof ApiError && error.code === "not_implemented");
  globalThis.fetch = async () => json({ error: "Erreur interne" }, 503);
  await assert.rejects(api.decisions.list(), error => error instanceof ApiError && error.code === "server");
});

test("convertit une panne réseau en erreur réseau", async () => {
  globalThis.fetch = async () => { throw new TypeError("offline"); };
  await assert.rejects(createHttpApi("https://api.example.com").decisions.list(),
    error => error instanceof ApiError && error.code === "network");
});

test("interrompt une requête qui dépasse le délai configuré", async () => {
  globalThis.fetch = (_input, init) => new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
  });
  await assert.rejects(createHttpApi("https://api.example.com", 5).decisions.list(),
    error => error instanceof ApiError && error.code === "server" && error.message.includes("Délai dépassé"));
});

test("convertit une erreur du fournisseur de session en erreur d'authentification", async () => {
  setTokenProvider(async () => { throw new Error("session unavailable"); });
  globalThis.fetch = async () => { throw new Error("fetch must not be called"); };
  await assert.rejects(createHttpApi("https://api.example.com").decisions.list(),
    error => error instanceof ApiError && error.code === "unauthorized");
});

test("teste une connexion fournisseur sur la route dédiée et retourne le message backend", async () => {
  let request: { url: string; method: string } | undefined;
  globalThis.fetch = async (input, init) => {
    request = { url: String(input), method: String(init?.method) };
    return json({ message: "Anthropic répond correctement." });
  };
  const result = await createHttpApi("https://api.example.com").integrations.test("connection-123");
  assert.deepEqual(request, { url: "https://api.example.com/api/connections/connection-123/test", method: "POST" });
  assert.equal(result, "Anthropic répond correctement.");
});
