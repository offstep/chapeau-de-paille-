import { fileURLToPath } from "node:url";
import { getDatabase } from "../infrastructure/database.mjs";
import { loadSkillCatalog } from "./registry.mjs";
import { createSkillRuntime } from "./runtime.mjs";
import { createPostgresRunStore } from "./postgres-run-store.mjs";

/**
 * Compose the skill runtime with Chapeau's shared PostgreSQL connection.
 * The caller must provide an executor; this factory does not choose a provider,
 * apply migrations, expose HTTP routes, or enable production mode by itself.
 */
export async function createPersistentSkillRuntime({
  executor,
  env = process.env,
  database = null,
  rootDir = fileURLToPath(new URL("../../", import.meta.url)),
  ...runtimeOptions
} = {}) {
  if (typeof executor !== "function") {
    throw new TypeError("Un adaptateur executor doit être fourni explicitement.");
  }

  const sql = database ?? getDatabase(env);
  const catalog = await loadSkillCatalog({ rootDir });
  const store = createPostgresRunStore({ sql });

  return createSkillRuntime({
    catalog,
    executor,
    store,
    ...runtimeOptions
  });
}
