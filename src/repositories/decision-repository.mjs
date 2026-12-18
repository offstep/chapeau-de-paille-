import { getDatabase } from "../infrastructure/database.mjs";

export async function createDecisionProposal(proposal, actorId = null) {
  const sql = getDatabase();

  return sql.begin(async tx => {
    const [decision] = await tx`
      INSERT INTO decisions (title, description, decision_type, status, decided_by, payload)
      VALUES (
        ${proposal.title},
        ${proposal.description},
        ${proposal.decisionType},
        'pending',
        ${actorId},
        ${tx.json(proposal.payload ?? {})}
      )
      RETURNING *
    `;

    await tx`
      INSERT INTO audit_events
        (actor_type, actor_id, action, entity_type, entity_id, after_state, metadata)
      VALUES (
        'agent',
        ${actorId},
        'decision.proposed',
        'decision',
        ${decision.id},
        ${tx.json({ status: decision.status, title: decision.title })},
        ${tx.json({ decisionType: decision.decision_type })}
      )
    `;

    return decision;
  });
}

export async function listPendingDecisions(limit = 50) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 200) {
    throw new RangeError("La limite doit être comprise entre 1 et 200.");
  }

  const sql = getDatabase();
  return sql`
    SELECT id, title, description, decision_type, status, payload, created_at
    FROM decisions
    WHERE status = 'pending'
    ORDER BY created_at ASC
    LIMIT ${limit}
  `;
}

export async function decideProposal({ decisionId, outcome, presidentId, rationale }) {
  if (!["approved", "rejected"].includes(outcome)) {
    throw new Error("La décision doit être approved ou rejected.");
  }
  if (!presidentId || !rationale?.trim()) {
    throw new Error("L'identité du Président et la justification sont obligatoires.");
  }

  const sql = getDatabase();

  return sql.begin(async tx => {
    const [decision] = await tx`
      UPDATE decisions
      SET status = ${outcome},
          decided_by = ${presidentId},
          rationale = ${rationale.trim()},
          decided_at = now(),
          updated_at = now()
      WHERE id = ${decisionId} AND status = 'pending'
      RETURNING *
    `;

    if (!decision) {
      throw new Error("Décision introuvable ou déjà traitée.");
    }

    await tx`
      INSERT INTO audit_events
        (actor_type, actor_id, action, entity_type, entity_id, after_state, metadata)
      VALUES (
        'president',
        ${presidentId},
        ${"decision." + outcome},
        'decision',
        ${decision.id},
        ${tx.json({ status: decision.status, rationale: decision.rationale })},
        ${tx.json({ title: decision.title })}
      )
    `;

    return decision;
  });
}
