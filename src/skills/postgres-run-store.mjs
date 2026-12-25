function parseJson(value) {
  if (value === null || value === undefined) return null;
  return typeof value === "string" ? JSON.parse(value) : value;
}

function mapRun(row, events = []) {
  if (!row) return null;
  return {
    id: row.id,
    skillId: row.skill_id,
    skillVersion: row.skill_version,
    mode: row.mode,
    status: row.status,
    actorId: row.actor_id,
    inputHash: row.input_hash,
    idempotencyKey: row.idempotency_key,
    createdAt: new Date(row.created_at).toISOString(),
    startedAt: new Date(row.started_at).toISOString(),
    completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null,
    result: parseJson(row.result),
    error: parseJson(row.error),
    events
  };
}

async function readEvents(query, runId) {
  const rows = await query`
    SELECT event_type, payload, occurred_at
    FROM skill_run_events
    WHERE run_id = ${runId}
    ORDER BY id ASC
  `;
  return rows.map((row) => ({
    ...parseJson(row.payload),
    type: row.event_type,
    at: new Date(row.occurred_at).toISOString()
  }));
}

/**
 * Durable store implementing the runtime store contract.
 * Pass the shared postgres.js client; this module never opens a connection itself.
 */
export function createPostgresRunStore({ sql } = {}) {
  if (typeof sql !== "function" || typeof sql.begin !== "function") {
    throw new TypeError("Un client postgres.js connecté est requis.");
  }

  async function get(runId) {
    const rows = await sql`SELECT * FROM skill_runs WHERE id = ${runId} LIMIT 1`;
    if (!rows[0]) return null;
    return mapRun(rows[0], await readEvents(sql, runId));
  }

  return Object.freeze({
    async findByIdempotencyKey(key) {
      const rows = await sql`
        SELECT * FROM skill_runs WHERE idempotency_key = ${key} LIMIT 1
      `;
      if (!rows[0]) return null;
      return mapRun(rows[0], await readEvents(sql, rows[0].id));
    },

    async create(run) {
      await sql.begin(async (tx) => {
        await tx`
          INSERT INTO skill_runs (
            id, skill_id, skill_version, mode, status, actor_id, input_hash,
            idempotency_key, result, error, created_at, started_at, completed_at
          ) VALUES (
            ${run.id}, ${run.skillId}, ${run.skillVersion}, ${run.mode},
            ${run.status}, ${run.actorId}, ${run.inputHash},
            ${run.idempotencyKey}, NULL, NULL, ${run.createdAt},
            ${run.startedAt}, NULL
          )
        `;
        for (const event of run.events) {
          const { type, at, ...payload } = event;
          await tx`
            INSERT INTO skill_run_events (run_id, event_type, payload, occurred_at)
            VALUES (${run.id}, ${type}, ${JSON.stringify(payload)}::jsonb, ${at})
          `;
        }
      });
      return run;
    },

    async update(run) {
      await sql.begin(async (tx) => {
        const resultJson = run.result === null ? null : JSON.stringify(run.result);
        const errorJson = run.error === null ? null : JSON.stringify(run.error);
        const updated = await tx`
          UPDATE skill_runs SET
            status = ${run.status},
            result = ${resultJson}::jsonb,
            error = ${errorJson}::jsonb,
            completed_at = ${run.completedAt}
          WHERE id = ${run.id}
          RETURNING id
        `;
        if (!updated[0]) throw new Error("RUN_NOT_FOUND");

        await tx`DELETE FROM skill_run_events WHERE run_id = ${run.id}`;
        for (const event of run.events) {
          const { type, at, ...payload } = event;
          await tx`
            INSERT INTO skill_run_events (run_id, event_type, payload, occurred_at)
            VALUES (${run.id}, ${type}, ${JSON.stringify(payload)}::jsonb, ${at})
          `;
        }
      });
      return run;
    },

    get,

    async listEvents(runId) {
      return readEvents(sql, runId);
    }
  });
}
