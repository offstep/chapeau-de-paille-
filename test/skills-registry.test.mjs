import test from "node:test";
import assert from "node:assert/strict";
import { loadSkillCatalog, listSkills, prepareSkillActivation } from "../src/skills/registry.mjs";

const rootDir = process.cwd();

test("charge les 10 skills du registre et expose uniquement leurs métadonnées dans la liste", async () => {
  const catalog = await loadSkillCatalog({ rootDir });
  assert.equal(catalog.skills.length, 10);
  assert.equal(listSkills(catalog).length, 10);
  assert.equal(catalog.get("risk-assessment").metadata.name, "risk-assessment");
  assert.equal(Object.hasOwn(listSkills(catalog)[0], "markdown"), false);
});

test("refuse un skill documenté ou seulement validé structurellement", async () => {
  const catalog = await loadSkillCatalog({ rootDir });
  const result = prepareSkillActivation({ catalog, skillId: "risk-assessment", presidentialApproval: true });
  assert.deepEqual(result, { allowed: false, code: "SKILL_NOT_TESTED" });
});

test("refuse l'activation sans approbation présidentielle même après tests", async () => {
  const catalog = await loadSkillCatalog({ rootDir });
  const testedCatalog = { ...catalog, get(id) {
    const skill = catalog.get(id);
    return skill ? { ...skill, status: "scenario_tested" } : null;
  }};
  const result = prepareSkillActivation({ catalog: testedCatalog, skillId: "risk-assessment" });
  assert.deepEqual(result, { allowed: false, code: "PRESIDENTIAL_APPROVAL_REQUIRED" });
});

test("une activation éligible exige encore un adaptateur explicite", async () => {
  const catalog = await loadSkillCatalog({ rootDir });
  const testedCatalog = { ...catalog, get(id) {
    const skill = catalog.get(id);
    return skill ? { ...skill, status: "scenario_tested" } : null;
  }};
  const result = prepareSkillActivation({
    catalog: testedCatalog, skillId: "risk-assessment", presidentialApproval: true
  });
  assert.equal(result.allowed, true);
  assert.equal(result.execution, "ADAPTER_REQUIRED");
});

test("refuse les identifiants inconnus", async () => {
  const catalog = await loadSkillCatalog({ rootDir });
  assert.deepEqual(
    prepareSkillActivation({ catalog, skillId: "skill-inexistant", presidentialApproval: true }),
    { allowed: false, code: "SKILL_NOT_FOUND" }
  );
});
