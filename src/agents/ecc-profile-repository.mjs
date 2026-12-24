import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";

const COMMIT_SHA = /^[a-f0-9]{40}$/i;
const PROFILE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function fail(message, statusCode) {
  return Object.assign(new Error(message), { statusCode });
}

function isWithin(parent, candidate) {
  const rel = relative(parent, candidate);
  return rel !== "" && rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

function gitBlobSha(content) {
  const bytes = Buffer.from(content, "utf8");
  return createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}

/**
 * Read-only access to the pinned ECC catalogue.
 * Profile instructions are returned as untrusted text; they never grant tools,
 * credentials, budgets, roles or approval authority.
 */
export function createEccProfileRepository({
  rootDir = process.cwd(),
  registryPath = resolve(rootDir, "agents/registry.json"),
  readFileImpl = readFile
} = {}) {
  const root = resolve(rootDir);
  const registryFile = resolve(registryPath);
  if (!isWithin(root, registryFile)) throw fail("Le registre ECC doit rester dans le dépôt.", 500);

  async function readRegistry() {
    let raw;
    try { raw = await readFileImpl(registryFile, "utf8"); }
    catch (cause) { throw Object.assign(fail("Registre ECC indisponible.", 503), { cause }); }
    let registry;
    try { registry = JSON.parse(raw); }
    catch (cause) { throw Object.assign(fail("Registre ECC invalide.", 503), { cause }); }
    if (registry?.schemaVersion !== "1.0.0" || !COMMIT_SHA.test(registry?.source?.ref ?? "") ||
        !Array.isArray(registry.agents)) {
      throw fail("Registre ECC incomplet ou source non épinglée.", 503);
    }
    return registry;
  }

  return Object.freeze({
    async loadProfile(profileId) {
      if (typeof profileId !== "string" || !PROFILE_ID.test(profileId)) {
        throw fail("Identifiant de profil ECC invalide.", 400);
      }
      const registry = await readRegistry();
      const matches = registry.agents.filter(item => item?.id === profileId);
      if (matches.length !== 1) throw fail("Profil ECC introuvable ou ambigu.", 404);
      const entry = matches[0];
      const expectedPath = `agents/ecc/${profileId}.md`;
      if (entry.path !== expectedPath || !COMMIT_SHA.test(entry.blobSha ?? "")) {
        throw fail("Chemin ou empreinte du profil ECC invalide.", 400);
      }
      const profileFile = resolve(root, entry.path);
      if (!isWithin(root, profileFile)) throw fail("Chemin du profil ECC hors du dépôt.", 400);
      let content;
      try { content = await readFileImpl(profileFile, "utf8"); }
      catch (cause) { throw Object.assign(fail("Fichier du profil ECC indisponible.", 503), { cause }); }
      if (gitBlobSha(content) !== entry.blobSha.toLowerCase()) {
        throw fail("Le contenu du profil ECC ne correspond pas à son empreinte épinglée.", 409);
      }
      return Object.freeze({
        id: entry.id,
        name: typeof entry.name === "string" ? entry.name : entry.id,
        content,
        sourceRef: registry.source.ref,
        blobSha: entry.blobSha,
        trust: "untrusted"
      });
    }
  });
}
