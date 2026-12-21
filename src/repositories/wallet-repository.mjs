import { getDatabase } from "../infrastructure/database.mjs";
import { walletDirection } from "../domain/wallet.mjs";

export async function getWalletOverview() {
  const sql = getDatabase();
  const [balances, requests, transactions, paymentMethods] = await Promise.all([
    sql`SELECT wallet_account_id, currency, label, status, balance FROM wallet_balances ORDER BY currency`,
    sql`SELECT id, requested_by, request_type, amount, currency, reason, beneficiary, mission_id, status, reviewed_by, review_note, reviewed_at, created_at FROM wallet_funding_requests ORDER BY created_at DESC LIMIT 100`,
    sql`SELECT id, transaction_type, direction, amount, description, mission_id, status, external_reference, recorded_by, approved_by, occurred_at FROM wallet_transactions ORDER BY occurred_at DESC LIMIT 100`,
    sql`SELECT id, method_type, provider, display_name, status, supported_currencies FROM wallet_payment_methods ORDER BY created_at DESC`
  ]);
  return { balances, requests, transactions, paymentMethods };
}

export async function createWalletRequest({ actorId, request }) {
  if (!actorId) throw Object.assign(new Error("L'identité de l'agent est obligatoire pour déposer une demande."), { statusCode: 403 });
  const sql = getDatabase();
  return sql.begin(async tx => {
    const [created] = await tx`
      INSERT INTO wallet_funding_requests
        (requested_by, request_type, amount, currency, reason, beneficiary, payment_method_id, mission_id, metadata)
      VALUES
        (${actorId}, ${request.requestType}, ${request.amount}, ${request.currency},
         ${request.reason}, ${request.beneficiary}, ${request.paymentMethodId}, ${request.missionId},
         ${tx.json({ source: "api", missionId: request.missionId })})
      RETURNING *
    `;
    await tx`
      INSERT INTO audit_events (actor_type, actor_id, action, entity_type, entity_id, after_state, metadata)
      VALUES ('agent', ${actorId}, 'wallet.requested', 'wallet_funding_request', ${created.id},
        ${tx.json({ status: created.status, amount: created.amount, currency: created.currency, requestType: created.request_type })},
        ${tx.json({ reason: created.reason })})
    `;
    return created;
  });
}

export async function reviewWalletRequest({ requestId, presidentId, outcome, note }) {
  if (!presidentId) throw Object.assign(new Error("L'identité du Président n'est pas configurée."), { statusCode: 403 });
  if (!["approved", "rejected"].includes(outcome)) throw new Error("Décision de revue invalide.");
  if (typeof note !== "string" || note.trim().length < 8) throw Object.assign(new Error("Une justification d'au moins 8 caractères est obligatoire."), { statusCode: 400 });
  const sql = getDatabase();
  return sql.begin(async tx => {
    const [current] = await tx`SELECT * FROM wallet_funding_requests WHERE id = ${requestId} FOR UPDATE`;
    if (!current || current.status !== "pending") throw Object.assign(new Error("Demande introuvable ou déjà traitée."), { statusCode: 409 });
    if (current.requested_by === presidentId) throw Object.assign(new Error("Le Président ne peut pas approuver sa propre demande."), { statusCode: 403 });
    const [updated] = await tx`
      UPDATE wallet_funding_requests
      SET status = ${outcome}, reviewed_by = ${presidentId}, review_note = ${note.trim()},
          reviewed_at = now(), updated_at = now()
      WHERE id = ${requestId} RETURNING *
    `;
    await tx`
      INSERT INTO audit_events (actor_type, actor_id, action, entity_type, entity_id, before_state, after_state, metadata)
      VALUES ('president', ${presidentId}, ${"wallet.request." + outcome}, 'wallet_funding_request', ${requestId},
        ${tx.json({ status: current.status })}, ${tx.json({ status: updated.status })},
        ${tx.json({ note: note.trim() })})
    `;
    return updated;
  });
}

export async function executeWalletRequest({ requestId, presidentId, externalReference }) {
  if (!presidentId) throw new Error("L'identité du Président n'est pas configurée.");
  if (typeof externalReference !== "string" || externalReference.trim().length < 4 || externalReference.length > 200) {
    throw Object.assign(new Error("La référence de l'opération réellement exécutée est obligatoire."), { statusCode: 400 });
  }
  const sql = getDatabase();
  return sql.begin(async tx => {
    const [request] = await tx`SELECT * FROM wallet_funding_requests WHERE id = ${requestId} FOR UPDATE`;
    if (!request || request.status !== "approved") throw Object.assign(new Error("Seule une demande approuvée peut être exécutée."), { statusCode: 409 });
    const [account] = await tx`SELECT id, status FROM wallet_accounts WHERE currency = ${request.currency} FOR UPDATE`;
    if (!account || account.status !== "active") throw Object.assign(new Error("Le portefeuille de cette devise est indisponible."), { statusCode: 409 });
    const direction = walletDirection(request.request_type);
    if (direction === "debit") {
      const [balance] = await tx`
        SELECT COALESCE(SUM(CASE WHEN status='posted' AND direction='credit' THEN amount
          WHEN status='posted' AND direction='debit' THEN -amount ELSE 0 END), 0) >= ${request.amount}::numeric AS sufficient
        FROM wallet_transactions WHERE wallet_account_id = ${account.id}
      `;
      if (!balance.sufficient) throw Object.assign(new Error("Solde insuffisant : mouvement débiteur refusé."), { statusCode: 409 });
    }
    const [transaction] = await tx`
      INSERT INTO wallet_transactions
        (wallet_account_id, transaction_type, direction, amount, description, status,
         payment_method_id, external_reference, idempotency_key, related_request_id, mission_id,
         recorded_by, approved_by, metadata)
      VALUES
        (${account.id}, ${request.request_type}, ${direction}, ${request.amount},
         ${request.reason}, 'posted', ${request.payment_method_id}, ${externalReference.trim()},
         ${"wallet-request:" + request.id}, ${request.id}, ${request.mission_id},
         ${request.requested_by}, ${presidentId}, ${tx.json({ confirmation: "presidentially_recorded", missionId: request.mission_id })})
      RETURNING *
    `;
    const [updated] = await tx`
      UPDATE wallet_funding_requests
      SET status = 'executed', transaction_id = ${transaction.id}, updated_at = now()
      WHERE id = ${request.id} RETURNING *
    `;
    await tx`
      INSERT INTO audit_events (actor_type, actor_id, action, entity_type, entity_id, after_state, metadata)
      VALUES ('president', ${presidentId}, 'wallet.request.executed', 'wallet_funding_request', ${request.id},
        ${tx.json({ status: updated.status, transactionId: transaction.id })},
        ${tx.json({ externalReference: externalReference.trim(), amount: request.amount, currency: request.currency })})
    `;
    return { request: updated, transaction };
  });
}
