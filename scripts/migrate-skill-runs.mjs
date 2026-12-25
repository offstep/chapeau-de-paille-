import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { getDatabase, closeDatabase } from "../src/infrastructure/database.mjs";

const migrationPath = fileURLToPath(new URL("../migrations/002_skill_execution_runs.sql", import.meta.url));

try {
  const sql = getDatabase();
  const migration = await readFile(migrationPath, "utf8");
  await sql.unsafe(migration);
  console.log("Migration 002_skill_execution_runs appliquée.");
} catch (error) {
  console.error("Échec de la migration des exécutions de skills.");
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
