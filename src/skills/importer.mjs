import { createHash } from "node:crypto";
import path from "node:path";

const ACCEPTED_LICENSES = new Set(["MIT", "Apache-2.0"]);

function parseFrontmatter(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) throw new Error("Frontmatter YAML absent ou invalide.");
  const fields = {};
  for (const line of match[1].split(/\r?\n/)) {
    const entry = line.match(/^([a-zA-Z][\w-]*):\s*(.*?)\s*$/);
    if (entry) fields[entry[1]] = entry[2].replace(/^[\"']|[\"']$/g, "");
  }
  return fields;
}

function safeSkillId(value) {
  return typeof value === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

/**
 * Validates a caller-supplied, pinned source snapshot.
 * This function performs no network access, filesystem writes, code execution,
 * activation, or permission changes.
 */
export function prepareExternalSkillImport({
  source,
  markdown,
  license,
  licenseNotice = null,
  existingIds = []
}) {
  if (!source || typeof source !== "object") throw new TypeError("Métadonnées source obligatoires.");
  const { repository, commit, path: sourcePath, status, id, version } = source;
  if (typeof repository !== "string" || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) {
    throw new Error("Dépôt source invalide.");
  }
  if (typeof commit !== "string" || !/^[a-f0-9]{40}$/i.test(commit)) {
    throw new Error("Commit source exact obligatoire.");
  }
  if (typeof sourcePath !== "string" || sourcePath.startsWith("/") ||
      sourcePath.split(/[\\/]/).some(part => part === ".." || part === "")) {
    throw new Error("Chemin source non sûr.");
  }
  if (status !== "accepted") throw new Error("Seules les compétences source au statut accepted peuvent être importées.");
  if (!safeSkillId(id)) throw new Error("Identifiant de compétence invalide.");
  if (!/^\d+\.\d+\.\d+$/.test(version ?? "")) throw new Error("Version sémantique invalide.");
  if (!Array.isArray(existingIds) || existingIds.includes(id)) throw new Error("Identifiant déjà présent ou liste existante invalide.");
  if (typeof markdown !== "string" || markdown.length === 0 || markdown.length > 200_000) {
    throw new Error("Contenu Markdown absent ou trop volumineux.");
  }
  if (!ACCEPTED_LICENSES.has(license)) throw new Error("Licence absente ou non prise en charge par la politique d'import.");
  if (licenseNotice !== null && typeof licenseNotice !== "string") throw new Error("Notice de licence invalide.");

  const metadata = parseFrontmatter(markdown);
  if (metadata.name !== id || metadata.version !== version) {
    throw new Error("Les métadonnées du skill ne correspondent pas à la source.");
  }
  const sha256 = createHash("sha256").update(markdown, "utf8").digest("hex");
  const destination = path.posix.join("skills", "external", id, "SKILL.md");
  return Object.freeze({
    allowed: true,
    status: "pending_presidential_approval",
    skill: Object.freeze({
      id, version, path: destination, status: "documented",
      owner: "Commerce / imported skill",
      risk: "high",
      automation: "recommendation_only"
    }),
    provenance: Object.freeze({
      repository, commit, sourcePath, sha256, license,
      licenseNotice, importedAt: null
    }),
    execution: "NOT_EXECUTED",
    activation: "NOT_ACTIVATED",
    authorityGranted: false
  });
}
