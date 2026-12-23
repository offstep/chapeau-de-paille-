import { getDatabase } from "../infrastructure/database.mjs";
import { calculateAiMaximumCost, validateAiBudgetQuoteInput } from "../domain/ai-budget.mjs";

function assertUuid(value) {
  if (typeof value !== "string" || !/^[0-9a-f-]{36}$/i.test(value)) {
    throw Object.assign(new Error("Identifiant de réservation invalide."), { statusCode: 400 });
  }
}

function validateUsage(input = {}) {
  assertUuid(input.reservationId);
  for (const field of ["inputTokens", "outputTokens"]) {
    if (!Number.isSafeInteger(input[field]) || input[field] < 0 || input[field] > 2_000_000) {
      throw Object.assign(new Error(`${field} invalide.`), { statusCode: 400 });
    }
  }
}

function decimalToScaled(decimal) {
  const [whole, fraction = ""] = String(decimal).split(".");
  return BigInt(whole) * 100_000_000n + BigInt(fraction.padEnd(8, "0"));
}

function centsCeiling(decimal) {
  return (decimalToScaled(decimal) + 999_999n) / 1_000_000n;
}

export async function reserveAiBudget(input) {
  const quote = validateAiBudgetQuoteInput(input);
  const sql = getDatabase();
  return sql.begin(async tx => {
    const duplicate = await tx.unsafe(
      "SELECT id,status,request_reference FROM ai_budget_reservations WHERE request_reference=$1 LIMIT 1",
      [quote.requestReference]
    );
    if (duplicate[0]) throw Object.assign(new Error("Cette référence de réservation IA existe déjà."), { statusCode: 409 });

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
    if (!pricing) throw Object.assign(new Error("Aucun tarif vérifié et actif n'est configuré pour ce modèle et cette devise."), { statusCode: 409 });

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
      "SELECT COALESCE(SUM(reserved_amount),0)::numeric(18,8) AS reserved_total FROM ai_budget_reservations WHERE currency=$1 AND status IN ('reserved','in_flight')",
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

export async function markAiBudgetReservationStarted({ reservationId } = {}) {
  assertUuid(reservationId);
  const sql = getDatabase();
  const rows = await sql.unsafe(
    "UPDATE ai_budget_reservations SET status='in_flight',provider_started_at=now(),updated_at=now() WHERE id=$1 AND status='reserved' AND expires_at>now() RETURNING id,status,provider_started_at",
    [reservationId]
  );
  if (!rows[0]) throw Object.assign(new Error("Réservation absente, expirée ou déjà utilisée : appel IA interdit."), { statusCode: 409 });
  return { reservation:rows[0] };
}

export async function settleAiBudgetReservation(input = {}) {
  validateUsage(input);
  const sql = getDatabase();
  return sql.begin(async tx => {
    const locked = await tx.unsafe(
      "SELECT r.*,p.input_price_per_million,p.output_price_per_million FROM ai_budget_reservations r JOIN ai_model_pricing p ON p.id=r.pricing_id WHERE r.id=$1 FOR UPDATE OF r",
      [input.reservationId]
    );
    const reservation = locked[0];
    if (!reservation) throw Object.assign(new Error("Réservation IA introuvable."), { statusCode: 404 });
    if (["settled","exceeded"].includes(reservation.status)) {
      return { settled:true, idempotent:true, status:reservation.status, actualCost:String(reservation.actual_cost) };
    }
    if (reservation.status !== "in_flight") {
      throw Object.assign(new Error("Aucun appel fournisseur démarré pour cette réservation."), { statusCode: 409 });
    }

    const actualCost = calculateAiMaximumCost({
      maxInputTokens:input.inputTokens,
      maxOutputTokens:input.outputTokens,
      inputPricePerMillion:String(reservation.input_price_per_million),
      outputPricePerMillion:String(reservation.output_price_per_million)
    });
    const chargedCents = centsCeiling(actualCost);
    const chargedAmount = (chargedCents / 100n).toString() + "." + String(chargedCents % 100n).padStart(2,"0");
    const exceeded = input.inputTokens > reservation.max_input_tokens ||
      input.outputTokens > reservation.max_output_tokens ||
      decimalToScaled(actualCost) > decimalToScaled(reservation.reserved_amount);

    const usageRows = await tx.unsafe(
      "INSERT INTO ai_usage_events(provider,model,agent_id,mission_id,input_tokens,output_tokens,cost_amount,currency,request_reference,metadata) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb) RETURNING id",
      [reservation.provider,reservation.model,reservation.agent_id ? String(reservation.agent_id) : null,null,input.inputTokens,input.outputTokens,actualCost,reservation.currency,`reservation:${reservation.id}`,JSON.stringify({reservationId:reservation.id,chargedToWallet:chargedAmount,rounding:"wallet debit rounded up to currency cents"})]
    );
    const usageEventId = usageRows[0].id;

    if (chargedCents > 0n) {
      const accountRows = await tx.unsafe(
        "SELECT id FROM wallet_accounts WHERE currency=$1 FOR UPDATE",
        [reservation.currency]
      );
      if (!accountRows[0]) throw new Error("Portefeuille introuvable pendant le règlement IA.");
      await tx.unsafe(
        "INSERT INTO wallet_transactions(wallet_account_id,transaction_type,direction,amount,description,status,idempotency_key,recorded_by,category,metadata) VALUES($1,'expense','debit',$2,$3,'posted',$4,'system','ai_usage',$5::jsonb)",
        [accountRows[0].id,chargedAmount,`Consommation IA ${reservation.provider}/${reservation.model}`,`ai-usage:${reservation.id}`,JSON.stringify({reservationId:reservation.id,usageEventId,exactCost:actualCost,exceededReservation:exceeded})]
      );
    }

    const updated = await tx.unsafe(
      "UPDATE ai_budget_reservations SET status=$2,actual_input_tokens=$3,actual_output_tokens=$4,actual_cost=$5,usage_event_id=$6,settled_at=now(),updated_at=now(),metadata=metadata || $7::jsonb WHERE id=$1 RETURNING id,status,actual_cost,settled_at",
      [reservation.id,exceeded?"exceeded":"settled",input.inputTokens,input.outputTokens,actualCost,usageEventId,JSON.stringify({walletDebit:chargedAmount,requiresBudgetReview:exceeded})]
    );
    return { settled:true, idempotent:false, status:updated[0].status, actualCost, walletDebit:chargedAmount, usageEventId };
  });
}

export async function releaseAiBudgetReservation({ reservationId, reason = "provider_call_not_started" } = {}) {
  assertUuid(reservationId);
  const safeReason = typeof reason === "string" ? reason.trim().slice(0,200) : "provider_call_not_started";
  const sql = getDatabase();
  const rows = await sql.unsafe(
    "UPDATE ai_budget_reservations SET status='released',released_at=now(),updated_at=now(),metadata=metadata || $2::jsonb WHERE id=$1 AND status='reserved' AND expires_at>now() RETURNING id,status,released_at",
    [reservationId,JSON.stringify({releaseReason:safeReason})]
  );
  if (!rows[0]) return { released:false, reason:"reservation_not_active" };
  return { released:true, reservation:rows[0] };
}
