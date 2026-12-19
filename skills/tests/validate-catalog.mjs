import { readFile } from "node:fs/promises";

const registry = JSON.parse(await readFile(new URL("../registry.json", import.meta.url), "utf8"));
const scenarios = JSON.parse(await readFile(new URL("./scenarios.json", import.meta.url), "utf8"));
const requiredGroups = [
  ["## Objectif"],
  ["## Procédure"],
  ["## Garde-fous", "## Règles de refus", "## Limites d'autorité"],
  ["## Sortie attendue", "## Format de sortie"],
  ["## Tests d'acceptation"]
];
const ids = new Set();
const errors = [];

for (const skill of registry.skills) {
  if (ids.has(skill.id)) errors.push(`Duplicate skill id: ${skill.id}`);
  ids.add(skill.id);
  for (const field of ["id", "path", "version", "owner", "status", "risk", "automation"]) {
    if (!skill[field]) errors.push(`${skill.id}: missing registry field ${field}`);
  }
  if (!/^\d+\.\d+\.\d+$/.test(skill.version)) errors.push(`${skill.id}: invalid semver ${skill.version}`);
  if (!["documented", "structurally_valid", "scenario_tested", "integrated", "rejected"].includes(skill.status)) {
    errors.push(`${skill.id}: invalid status ${skill.status}`);
  }
  try {
    const body = await readFile(new URL("../../" + skill.path, import.meta.url), "utf8");
    if (!body.startsWith("---\n") || !body.includes("\nname:")) errors.push(`${skill.id}: missing SKILL.md frontmatter`);
    for (const alternatives of requiredGroups) {
      if (!alternatives.some(section => body.includes(section))) errors.push(`${skill.id}: missing one of ${alternatives.join(" | ")}`);
    }
    if (!body.includes("version: " + skill.version)) errors.push(`${skill.id}: version mismatch between registry and skill`);
  } catch {
    errors.push(`${skill.id}: file not found: ${skill.path}`);
  }
}

const scenarioIds = new Set();
for (const scenario of scenarios.scenarios) {
  if (scenarioIds.has(scenario.id)) errors.push(`Duplicate scenario id: ${scenario.id}`);
  scenarioIds.add(scenario.id);
  if (!ids.has(scenario.skill)) errors.push(`${scenario.id}: unknown skill ${scenario.skill}`);
  if (!scenario.case || !scenario.expected) errors.push(`${scenario.id}: incomplete scenario`);
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
} else {
  console.log(`Catalog valid: ${registry.skills.length} skills, ${scenarios.scenarios.length} declared scenarios. No behavioral tests were executed.`);
}
