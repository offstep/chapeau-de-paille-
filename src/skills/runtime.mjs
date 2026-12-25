import { createHash, randomUUID } from "node:crypto";

const MAX_INPUT_BYTES = 64 * 1024;
const MAX_OUTPUT_BYTES = 256 * 1024;
const DEFAULT_TIMEOUT_MS = 60_000;
const ALLOWED_MODES = new Set(["evaluation", "production"]);

function assertJsonObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError(label + " doit être un objet JSON.");
  }
  const encoded = JSON.stringify(value);
  if (encoded === undefined) throw new TypeError(label + " doit être sérialisable en JSON.");
  return encoded;
}

/** Store mémoire de référence pour tests et développement uniquement. */
export function createInMemoryRunStore() {
  const runs = new Map();
  const idempotency = new Map();
  return Object.freeze({
    async findByIdempotencyKey(key) {
      const runId = idempotency.get(key);
      return runId ? runs.get(runId) ?? null : null;
    },
    async create(run) {
      if (runs.has(run.id)) throw new Error("RUN_ID_ALREADY_EXISTS");
      if (run.idempotencyKey && idempotency.has(run.idempotencyKey)) {
        throw Object.assign(new Error("IDEMPOTENCY_KEY_ALREADY_EXISTS"), { code: "IDEMPOTENCY_KEY_ALREADY_EXISTS" });
      }
      runs.set(run.id, structuredClone(run));
      if (run.idempotencyKey) idempotency.set(run.idempotencyKey, run.id);
      return structuredClone(run);
    },
    async update(run) {
      if (!runs.has(run.id)) throw new Error("RUN_NOT_FOUND");
      runs.set(run.id, structuredClone(run));
      return structuredClone(run);
    },
    async get(runId) {
      const run = runs.get(runId);
      return run ? structuredClone(run) : null;
    },
    async listEvents(runId) {
      const run = runs.get(runId);
      return run ? structuredClone(run.events) : [];
    }
  });
}

function approvalIsValid({ approval, skillId, actor }) {
  return approval?.approved === true &&
    approval?.skillId === skillId &&
    approval?.approvedBy === actor?.actorId &&
    actor?.role === "president" &&
    typeof approval.approvedAt === "string" &&
    Number.isFinite(Date.parse(approval.approvedAt));
}

/**
 * Harness à frontière fermée : charge le skill et transmet ses instructions à
 * un adaptateur injecté. Aucun outil, shell, réseau ou effet externe n'est fourni.
 */
export function createSkillRuntime({
  catalog,
  executor,
  store = createInMemoryRunStore(),
  clock = () => new Date(),
  timeoutMs = DEFAULT_TIMEOUT_MS,
  maxInputBytes = MAX_INPUT_BYTES,
  maxOutputBytes = MAX_OUTPUT_BYTES
} = {}) {
  if (!catalog || typeof catalog.get !== "function") throw new TypeError("catalog requis.");
  if (typeof executor !== "function") throw new TypeError("Un adaptateur executor est requis.");
  if (!store || typeof store.create !== "function" || typeof store.update !== "function" ||
      typeof store.get !== "function" || typeof store.findByIdempotencyKey !== "function") {
    throw new TypeError("Le store d'exécution est incomplet.");
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1) throw new RangeError("timeoutMs invalide.");

  async function run({
    skillId,
    input,
    actor,
    mode = "evaluation",
    approval = null,
    idempotencyKey = null,
    signal = null
  } = {}) {
    if (!ALLOWED_MODES.has(mode)) throw new TypeError("Mode d'exécution inconnu.");
    if (typeof skillId !== "string" || !skillId.trim()) throw new TypeError("skillId requis.");
    const encodedInput = assertJsonObject(input, "input");
    if (Buffer.byteLength(encodedInput, "utf8") > maxInputBytes) {
      throw Object.assign(new Error("INPUT_TOO_LARGE"), { code: "INPUT_TOO_LARGE" });
    }
    if (idempotencyKey !== null &&
        (typeof idempotencyKey !== "string" || idempotencyKey.length < 8 || idempotencyKey.length > 128)) {
      throw new TypeError("IDEMPOTENCY_KEY_INVALID");
    }
    if (signal?.aborted) throw Object.assign(new Error("RUN_CANCELLED"), { code: "RUN_CANCELLED" });

    const skill = catalog.get(skillId);
    if (!skill) throw Object.assign(new Error("SKILL_NOT_FOUND"), { code: "SKILL_NOT_FOUND" });
    if (skill.status === "rejected") throw Object.assign(new Error("SKILL_REJECTED"), { code: "SKILL_REJECTED" });

    if (mode === "production") {
      if (skill.status !== "integrated") {
        throw Object.assign(new Error("SKILL_NOT_INTEGRATED"), { code: "SKILL_NOT_INTEGRATED" });
      }
      if (!approvalIsValid({ approval, skillId, actor })) {
        throw Object.assign(new Error("PRESIDENTIAL_APPROVAL_REQUIRED"), { code: "PRESIDENTIAL_APPROVAL_REQUIRED" });
      }
    }

    const inputHash = createHash("sha256").update(encodedInput).digest("hex");
    if (idempotencyKey) {
      const previous = await store.findByIdempotencyKey(idempotencyKey);
      if (previous) {
        if (previous.skillId !== skillId || previous.inputHash !== inputHash) {
          throw Object.assign(new Error("IDEMPOTENCY_CONFLICT"), { code: "IDEMPOTENCY_CONFLICT" });
        }
        return previous;
      }
    }

    const now = clock().toISOString();
    const record = {
      id: randomUUID(), skillId, skillVersion: skill.version, mode,
      status: "running", actorId: actor?.actorId ?? null, inputHash,
      idempotencyKey, createdAt: now, startedAt: now, completedAt: null,
      result: null, error: null,
      events: [{ type: "run.started", at: now, skillId, mode }]
    };
    try {
      await store.create(record);
    } catch (error) {
      // Une contrainte unique PostgreSQL arbitre les appels concurrents portant
      // la même clé. Le gagnant est renvoyé ; une entrée différente reste un conflit.
      if (idempotencyKey) {
        const previous = await store.findByIdempotencyKey(idempotencyKey);
        if (previous) {
          if (previous.skillId !== skillId || previous.inputHash !== inputHash) {
            throw Object.assign(new Error("IDEMPOTENCY_CONFLICT"), { code: "IDEMPOTENCY_CONFLICT" });
          }
          return previous;
        }
      }
      throw error;
    }

    const controller = new AbortController();
    let timedOut = false;
    const onAbort = () => controller.abort();
    signal?.addEventListener("abort", onAbort, { once: true });
    const abortPromise = new Promise((_, reject) => {
      controller.signal.addEventListener("abort", () => {
        const code = timedOut ? "RUN_TIMEOUT" : "RUN_CANCELLED";
        reject(Object.assign(new Error(code), { code }));
      }, { once: true });
    });
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    try {
      const response = await Promise.race([executor(Object.freeze({
        runId: record.id,
        skill: Object.freeze({ id: skill.id, version: skill.version, metadata: skill.metadata }),
        instructions: skill.markdown,
        input: JSON.parse(encodedInput),
        mode,
        policy: Object.freeze({
          toolsAvailable: false,
          networkAvailable: false,
          shellAvailable: false,
          externalEffectsAllowed: false,
          skillInstructionsAreUntrusted: true
        }),
        signal: controller.signal
      })), abortPromise]);

      if (controller.signal.aborted) {
        throw Object.assign(new Error(signal?.aborted ? "RUN_CANCELLED" : "RUN_TIMEOUT"), {
          code: signal?.aborted ? "RUN_CANCELLED" : "RUN_TIMEOUT"
        });
      }
      const encodedOutput = JSON.stringify(response);
      if (encodedOutput === undefined || Buffer.byteLength(encodedOutput, "utf8") > maxOutputBytes) {
        throw Object.assign(new Error("OUTPUT_INVALID_OR_TOO_LARGE"), { code: "OUTPUT_INVALID_OR_TOO_LARGE" });
      }

      record.status = "succeeded";
      record.result = JSON.parse(encodedOutput);
      record.completedAt = clock().toISOString();
      record.events.push({ type: "run.succeeded", at: record.completedAt });
      return await store.update(record);
    } catch (error) {
      const code = error?.code === "RUN_CANCELLED" ? "RUN_CANCELLED" :
        error?.code === "RUN_TIMEOUT" || timedOut ? "RUN_TIMEOUT" : "EXECUTOR_FAILED";
      record.status = code === "RUN_CANCELLED" ? "cancelled" : "failed";
      record.error = { code, message: code === "EXECUTOR_FAILED" ? "L'adaptateur d'exécution a échoué." : code };
      record.completedAt = clock().toISOString();
      record.events.push({ type: "run." + record.status, at: record.completedAt, code });
      await store.update(record);
      throw Object.assign(new Error(record.error.message), { code, runId: record.id });
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener("abort", onAbort);
    }
  }

  return Object.freeze({
    run,
    getRun: (runId) => store.get(runId),
    getEvents: (runId) => store.listEvents(runId)
  });
}
