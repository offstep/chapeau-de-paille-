import { getDatabase } from "../infrastructure/database.mjs";
import { calculateAiMaximumCost, validateAiBudgetQuoteInput } from "../domain/ai-budget.mjs";

export async function reserveAiBudget(input) {
  const quote = validateAiBudgetQuoteInput(input);
  const sql = getDatabase();
  return sql.begin(async tx => {
    const duplicate = await tx.unsafe(
      "SELECT id,status,request_reference FROM ai_budget_reservations WHERE request_reference=$1 LIMIT 1",
      [quote.requestReference]
    );
    if (duplicate[0]) throw Object.assign(new Error("Cette référence de réservation IA existe déjà."), { statusCode: 409 });

    // Locking the currency account serializes reservations across every director and agent.
    const accounts = await tx.unsafe(
      "SELECT id,status FROM wallet_accounts WHERE currency=$1 FOR UPDATE",
      [quote.currency]
    );
    const account = accounts[0];
    if (!account || account.status !== "active") {
      throw Object.assign(new Error("Portefeuille IA absent ou indisponible pour cette devise."), { statusCode: 409 });
    }

    const pricingRows = await tx.unsafe(
      "SELECT id,input_price_per_million,output_price_per_million FROM ai_model_pricing WHERE provider=$1 AND model=$2 AND currency=$3 AND active=true FOR SHARE",
      [quote.provider,quote.model,quote.currency]
    );
    const pricing = pricingRows[0];
    if (!pricing) {
      throw Object.assign(new Error("Aucun tarif vérifié et actif n'est configuré pour ce modèle et cette devise."), { statusCode: 409 });
    }

    const reservedAmount = calculateAiMaximumCost({
      maxInputTokens:quote.maxInputTokens,
      maxOutputTokens:quote.maxOutputTokens,
      inputPricePerMillion:String(pricing.input_price_per_million),
      outputPricePerMillion:String(pricing.output_price_per_million)
    });

    await tx.unsafe(
      "UPDATE ai_budget_reservations SET status='expired',updated_at=now() WHERE currency=$1 AND status='reserved' AND expires_at<=now()",
      [quote.currency]
    );
    const balances = await tx.unsafe(
      "SELECT COALESCE(SUM(CASE WHEN status='posted' AND direction='credit' THEN amount WHEN status='posted' AND direction='debit' THEN -amount ELSE 0 END),0)::numeric(18,8) AS ledger_balance FROM wallet_transactions WHERE wallet_account_id=$1",
      [account.id]
    );
    const holds = await tx.unsafe(
      "SELECT COALESCE(SUM(reserved_amount),0)::numeric(18,8) AS reserved_total FROM ai_budget_reservations WHERE currency=$1 AND status='reserved' AND expires_at>now()",
      [quote.currency]
    );
    const balance = String(balances[0]?.ledger_balance ?? "0");
    const held = String(holds[0]?.reserved_total ?? "0");
    const enough = await tx.unsafe(
      "SELECT ($1::numeric - $2::numeric) >= $3::numeric AS sufficient",
      [balance,held,reservedAmount]
    );
    if (!enough[0]?.sufficient) {
      throw Object.assign(new Error("Budget IA disponible insuffisant : appel fournisseur refusé avant exécution."), { statusCode: 409 });
    }

    const rows = await tx.unsafe(
      "INSERT INTO ai_budget_reservations(request_reference,provider,model,currency,agent_id,run_id,work_item_id,pricing_id,max_input_tokens,max_output_tokens,reserved_amount,status,expires_at,metadata) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'reserved',now()+interval '15 minutes',$12::jsonb) RETURNING id,request_reference,provider,model,currency,reserved_amount,status,expires_at",
      [quote.requestReference,quote.provider,quote.model,quote.currency,quote.agentId,quote.runId,quote.workItemId,pricing.id,quote.maxInputTokens,quote.maxOutputTokens,reservedAmount,JSON.stringify({reservationPolicy:"max_tokens_before_provider_call"})]
    );
    return { reservation:rows[0], ledgerBalance:balance, alreadyReserved:held };
  });
}

export async function releaseAiBudgetReservation({ reservationId, reason = "provider_call_not_started" } = {}) {
  if (typeof reservationId !== "string" || !/^[0-9a-f-]{36}$/i.test(reservationId)) {
    throw Object.assign(new Error("Identifiant de réservation invalide."), { statusCode: 400 });
  }
  const safeReason = typeof reason === "string" ? reason.trim().slice(0,200) : "provider_call_not_started";
  const sql = getDatabase();
  const rows = await sql.unsafe(
    "UPDATE ai_budget_reservations SET status='released',released_at=now(),updated_at=now(),metadata=metadata || $2::jsonb WHERE id=$1 AND status='reserved' AND expires_at>now() RETURNING id,status,released_at",
    [reservationId,JSON.stringify({releaseReason:safeReason})]
  );
  if (!rows[0]) return { released:false, reason:"reservation_not_active" };
  return { released:true, reservation:rows[0] };
}
