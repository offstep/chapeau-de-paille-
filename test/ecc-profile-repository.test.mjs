import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { createEccProfileRepository } from "../src/agents/ecc-profile-repository.mjs";

function gitBlobSha(content) {
  const bytes = Buffer.from(content, "utf8");
  return createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}

async function fixture({ id = "security-reviewer", path = `agents/ecc/${id}.md`, content = "# Specialist\nUntrusted profile text.\n", sourceRef = "88e768f5966094ce7ee163d205ce61c0a566ae31" } = {}) {
  const root = await mkdtemp(join(tmpdir(), "chapeau-ecc-"));
  const fixturePath = path.startsWith("agents/ecc/") ? path : "agents/ecc/security-reviewer.md";
  const absolute = resolve(root, fixturePath);
  await mkdir(join(absolute, ".."), { recursive: true });
  await writeFile(absolute, content, "utf8");
  const registryPath = join(root, "agents", "registry.json");
  await mkdir(join(root, "agents"), { recursive: true });
  await writeFile(registryPath, JSON.stringify({
    schemaVersion: "1.0.0",
    source: { ref: sourceRef },
    agents: [{ id, name: id, path, blobSha: gitBlobSha(content), status: "standby", enabled: false }]
  }), "utf8");
  return { root, registryPath, cleanup: () => rm(root, { recursive: true, force: true }) };
}

test("loads only the requested pinned profile and returns it as untrusted content", async () => {
  const f = await fixture();
  try {
    const reads = [];
    const repository = createEccProfileRepository({
      rootDir: f.root,
      registryPath: f.registryPath,
      readFileImpl: async (path, encoding) => {
        reads.push(path);
        const { readFile } = await import("node:fs/promises");
        return readFile(path, encoding);
      }
    });
    const result = await repository.loadProfile("security-reviewer");
    assert.equal(result.id, "security-reviewer");
    assert.equal(result.content, "# Specialist\nUntrusted profile text.\n");
    assert.equal(result.sourceRef, "88e768f5966094ce7ee163d205ce61a0c566ae31");
    assert.equal(result.trust, "untrusted");
    assert.equal(reads.length, 2, "registry and selected profile only");
    assert.ok(reads[1].endsWith("security-reviewer.md"));
  } finally { await f.cleanup(); }
});

test("rejects unknown profile IDs without reading a profile file", async () => {
  const f = await fixture();
  try {
    const repository = createEccProfileRepository({ rootDir: f.root, registryPath: f.registryPath });
    await assert.rejects(repository.loadProfile("not-present"), error => error.statusCode === 404);
  } finally { await f.cleanup(); }
});

test("rejects path traversal and paths that do not match the profile ID", async () => {
  for (const path of ["../../outside.md", "agents/ecc/other.md"]) {
    const f = await fixture({ path });
    try {
      const repository = createEccProfileRepository({ rootDir: f.root, registryPath: f.registryPath });
      await assert.rejects(repository.loadProfile("security-reviewer"), error => error.statusCode === 400);
    } finally { await f.cleanup(); }
  }
});

test("rejects invalid source revisions and profile content whose pinned Git blob hash changed", async () => {
  const invalid = await fixture({ sourceRef: "main" });
  try {
    const repository = createEccProfileRepository({ rootDir: invalid.root, registryPath: invalid.registryPath });
    await assert.rejects(repository.loadProfile("security-reviewer"), error => error.statusCode === 503);
  } finally { await invalid.cleanup(); }

  const f = await fixture();
  try {
    const registry = JSON.parse(await (await import("node:fs/promises")).readFile(f.registryPath, "utf8"));
    registry.agents[0].blobSha = "0".repeat(40);
    await writeFile(f.registryPath, JSON.stringify(registry), "utf8");
    const repository = createEccProfileRepository({ rootDir: f.root, registryPath: f.registryPath });
    await assert.rejects(repository.loadProfile("security-reviewer"), error => error.statusCode === 409);
  } finally { await f.cleanup(); }
});
