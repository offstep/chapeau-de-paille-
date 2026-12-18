import postgres from "postgres";

let client;

export function getDatabase(env = process.env) {
  if (client) return client;

  const connectionString = env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL est absente. Configurez-la dans les secrets du backend.");
  }

  client = postgres(connectionString, {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 10,
    prepare: false
  });

  return client;
}

export async function closeDatabase() {
  if (!client) return;
  const activeClient = client;
  client = undefined;
  await activeClient.end({ timeout: 5 });
}
