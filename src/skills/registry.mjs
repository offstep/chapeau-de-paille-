import { readFile } from "node:fs/promises";
import path from "node:path";

const VALID_STATUSES = new Set(["documented", "structurally_valid", "scenario_tested", "integrated", "rejected"]);

function assertSafeRelativePath(value) {
  if (typeof value !== "string" || value.length === 0 || path.isAbsolute(value)) {
    throw new Error("Chemin de skill invalide.");
  }
  const normalized = path.normalize(value);
  if (normalized === ".." || normalized.startsWith(".." + path.sep)) {
    throw new Error("Le chemin du skill sort du répertoire du projet.");
  }
  return normalized;
}

function parseFrontmatter(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) throw new Error("Frontmatter YAML absent ou invalide.");
  const fields = {};
  for (const line of match[1].split(/\r?\n/)) {
    // Les fichiers SKILL.md stockent version sous metadata: ; accepter l'indentation.
    const entry = line.match(/^\s*([a-zA-Z][\w-]*):\s*(.*?)\s*$/);
    if (entry) fields[entry[1]] = entry[2].replace(/^["']|["']$/g, "");
  }
  return fields;
}

export async function loadSkillCatalog({ rootDir }) {
  if (!rootDir) throw new Error("rootDir est obligatoire.");
  const registry = JSON.parse(await readFile(path.join(rootDir, "skills", "registry.json"), "utf8"));
  if (!Array.isArray(registry.skills)) throw new Error("Registre de skills invalide.");

  const ids = new Set();
  const loaded = [];
  for (const entry of registry.skills) {
    if (!entry || typeof entry.id !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.id)) {
      throw new Error("Identifiant de skill invalide.");
    }
    if (ids.has(entry.id)) throw new Error("Identifiant de skill dupliqué : " + entry.id);
    ids.add(entry.id);
    if (!VALID_STATUSES.has(entry.status)) throw new Error("Statut invalide pour " + entry.id + ".");
    if (!/^\d+\.\d+\.\d+$/.test(entry.version ?? "")) throw new Error("Version invalide pour " + entry.id + ".");

    const markdown = await readFile(path.join(rootDir, assertSafeRelativePath(entry.path)), "utf8");
    const metadata = parseFrontmatter(markdown);
    if (metadata.name !== entry.id) throw new Error("Le nom du fichier ne correspond pas au registre : " + entry.id);
    if (metadata.version !== entry.version) throw new Error("Version incohérente pour " + entry.id + ".");
    loaded.push(Object.freeze({ ...entry, markdown, metadata: Object.freeze(metadata) }));
  }

  return Object.freeze({
    schemaVersion: registry.schema_version,
    skills: Object.freeze(loaded),
    get(skillId) { return loaded.find(skill => skill.id === skillId) ?? null; }
  });
}

export function listSkills(catalog) {
  return catalog.skills.map(({ id, version, owner, status, risk, automation }) => ({
    id, version, owner, status, risk, automation
  }));
}

/** Prépare une autorisation, mais n'exécute jamais le contenu Markdown. */
export function prepareSkillActivation({ catalog, skillId, presidentialApproval = false }) {
  const skill = catalog.get(skillId);
  if (!skill) return { allowed: false, code: "SKILL_NOT_FOUND" };
  if (skill.status === "rejected") return { allowed: false, code: "SKILL_REJECTED" };
  if (!["scenario_tested", "integrated"].includes(skill.status)) {
    return { allowed: false, code: "SKILL_NOT_TESTED" };
  }
  if (presidentialApproval !== true) {
    return { allowed: false, code: "PRESIDENTIAL_APPROVAL_REQUIRED" };
  }
  return {
    allowed: true,
    code: "ACTIVATION_ELIGIBLE",
    skill: { id: skill.id, version: skill.version },
    execution: "ADAPTER_REQUIRED"
  };
}
