import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { prepareExternalSkillImport } from "../src/skills/importer.mjs";

const markdown = `---
name: product-opportunity-research
description: Evidence-led product opportunity research.
version: 1.0.0
---

# Product Opportunity Research

A documented workflow.
`;
const source = {
  repository: "offstep/open-assistant-skills",
  commit: "a".repeat(40),
  path: "skills/product-opportunity-research/SKILL.md",
  status: "accepted",
  id: "product-opportunity-research",
  version: "1.0.0"
};

test("prépare un import accepté, épinglé et non activé", () => {
  const result = prepareExternalSkillImport({
    source, markdown, license: "MIT", licenseNotice: "Copyright notice"
  });
  assert.equal(result.allowed, true);
  assert.equal(result.status, "pending_presidential_approval");
  assert.equal(result.skill.status, "documented");
  assert.equal(result.skill.path, "skills/external/product-opportunity-research/SKILL.md");
  assert.equal(result.provenance.sha256, createHash("sha256").update(markdown).digest("hex"));
  assert.equal(result.provenance.commit, source.commit);
  assert.equal(result.activation, "NOT_ACTIVATED");
  assert.equal(result.authorityGranted, false);
});

test("refuse un statut reviewed ou tested", () => {
  for (const status of ["proposed", "reviewed", "tested", "rejected"]) {
    assert.throws(() => prepareExternalSkillImport({
      source: { ...source, status }, markdown, license: "MIT"
    }), /accepted/);
  }
});

test("refuse les chemins source traversant les répertoires", () => {
  assert.throws(() => prepareExternalSkillImport({
    source: { ...source, path: "../outside/SKILL.md" }, markdown, license: "MIT"
  }), /Chemin source/);
});

test("refuse les identifiants dupliqués", () => {
  assert.throws(() => prepareExternalSkillImport({
    source, markdown, license: "MIT", existingIds: [source.id]
  }), /déjà présent/);
});

test("refuse une licence absente ou inconnue", () => {
  assert.throws(() => prepareExternalSkillImport({ source, markdown }), /Licence/);
  assert.throws(() => prepareExternalSkillImport({
    source, markdown, license: "UNLICENSED"
  }), /Licence/);
});

test("refuse un contenu dont les métadonnées divergent", () => {
  assert.throws(() => prepareExternalSkillImport({
    source, markdown: markdown.replace("1.0.0", "2.0.0"), license: "MIT"
  }), /métadonnées/);
});

test("refuse un commit non épinglé", () => {
  assert.throws(() => prepareExternalSkillImport({
    source: { ...source, commit: "main" }, markdown, license: "MIT"
  }), /Commit source exact/);
});
