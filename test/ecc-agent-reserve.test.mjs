import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";

const registryUrl = new URL("../agents/registry.json", import.meta.url);
const agentDirectoryUrl = new URL("../agents/ecc/", import.meta.url);

test("ECC reserve contains 72 unique, disabled standby profiles", async () => {
  const registry = JSON.parse(await readFile(registryUrl, "utf8"));
  const markdownFiles = (await readdir(agentDirectoryUrl)).filter(file => file.endsWith(".md")).sort();
  const ids = registry.agents.map(agent => agent.id);
  const paths = registry.agents.map(agent => agent.path).sort();

  assert.equal(registry.agents.length, 72);
  assert.equal(new Set(ids).size, 72);
  assert.equal(markdownFiles.length, 72);
  assert.deepEqual(paths, markdownFiles.map(file => `agents/ecc/${file}`));
  assert.equal(registry.source.repository, "https://github.com/affaan-m/ECC");
  assert.equal(registry.source.ref, "88e768f5966094ce7ee163d205ce61c0a566ae31");
  assert.equal(registry.source.license, "MIT");
  assert.equal(registry.policy.defaultStatus, "standby");
  assert.equal(registry.policy.executionEnabled, false);
  assert.equal(registry.policy.automaticScheduling, false);

  for (const agent of registry.agents) {
    assert.equal(agent.status, "standby", agent.id);
    assert.equal(agent.enabled, false, agent.id);
    assert.equal(agent.license, "MIT", agent.id);
    assert.ok(agent.upstream.includes("88e768f5966094ce7ee163d205ce61c0a566ae31"), agent.id);
    const content = await readFile(new URL(`../${agent.path}`, import.meta.url), "utf8");
    assert.ok(content.trim().length > 0, agent.id);
    const bytes = Buffer.from(content, "utf8");
    const blobSha = createHash("sha1").update(`blob ${bytes.length}\\0`).update(bytes).digest("hex");
    assert.equal(agent.blobSha, blobSha, `${agent.id} must match its pinned Git blob`);
  }
});
