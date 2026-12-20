# OpenAI usage gateway

The authenticated agent endpoint `POST /api/ai/responses` calls the central OpenAI Responses API connection. The agent's identity comes from the server-side bearer-token registry (`AUTH_TOKENS_JSON`), never from the JSON request body.

## Required server configuration

- `OPENAI_API_KEY`: secret stored only in the hosting provider's secret manager.
- `DATABASE_URL`: Neon connection string (pooled for application runtime).
- `AUTH_TOKENS_JSON`: an agent identity entry with role `agent` and a UUID `actorId`.
- `OPENAI_MODEL_PRICING_JSON`: server-side model rates in micro-USD per million tokens. Example for a test-only model:
  `{"gpt-test":{"inputRateMicroUsdPerMillion":1000000,"outputRateMicroUsdPerMillion":2000000}}`.

Do not copy the example rates as production pricing. Confirm the current OpenAI price for each model and update this configuration whenever provider pricing changes.

## Request

```http
POST /api/ai/responses
Authorization: Bearer <agent-runtime-token>
Content-Type: application/json

{
  "model": "gpt-test",
  "input": "Summarize the mission status.",
  "maxOutputTokens": 1200,
  "missionId": "optional-mission-uuid"
}
```

The API key is never sent to the agent. The agent cannot set its own identity or quota. The model must be in the agent's database allowlist.

## Execution sequence

1. Authenticate agent identity.
2. Validate input, model, and output cap.
3. Reserve estimated spend atomically in Neon.
4. Call OpenAI Responses API from the backend.
5. Read actual input/output token usage from the provider response.
6. Settle the reservation and append to the existing `ai_usage_events` ledger.
7. Return generated text and usage metrics.

The quota check and reservation are ordinary database/code operations and consume no OpenAI tokens. Only the actual provider call consumes tokens. If OpenAI rejects the request, the reservation is released. If OpenAI succeeds but accounting fails, the reservation remains open for reconciliation and is not silently released.

## Safety and current limits

- Agent identity must be a UUID matching an existing `agents.id` row.
- No agent can change budgets, model allowlists, or global limits through this endpoint.
- Input size is capped; output is capped at 8,192 tokens.
- The token estimate is deliberately conservative (one token per serialized input byte) to reduce quota overshoot; actual usage from OpenAI is authoritative.
- The database settlement disables the global or agent budget when actual spend exceeds its configured limit, preventing subsequent calls.
- Pricing must be maintained server-side and versioned. This first version supports configured text/model rates; multimodal pricing and provider-specific extra charges need separate handling.
- The migration must be applied to the intended Neon environment before the endpoint can work. A validation branch is used for migration testing; production/main is not changed by this work.
- Do not expose API keys, database credentials, or bearer tokens in logs, agent prompts, or tool responses.

## Initial budget configuration (presidential/admin operation)

The migration creates budgets disabled by default. After a real agent row exists, the President or trusted administrator can configure the global cap and that agent's monthly cap. Example only — replace the UUID, model, and amounts with approved values:

```sql
INSERT INTO public.ai_usage_global_budget
  (singleton, monthly_limit_micro_usd, enabled)
VALUES (true, 5000000, true) -- $5 monthly internal cap
ON CONFLICT (singleton) DO UPDATE
SET monthly_limit_micro_usd = EXCLUDED.monthly_limit_micro_usd,
    enabled = EXCLUDED.enabled,
    updated_at = now();

INSERT INTO public.ai_usage_agent_budgets
  (agent_id, monthly_limit_micro_usd, allowed_models, enabled)
VALUES
  ('<agent-uuid>', 1000000, ARRAY['<approved-model-id>'], true)
ON CONFLICT (agent_id) DO UPDATE
SET monthly_limit_micro_usd = EXCLUDED.monthly_limit_micro_usd,
    allowed_models = EXCLUDED.allowed_models,
    enabled = EXCLUDED.enabled,
    updated_at = now();
```

The agent quota must not exceed the global cap. A global cap is an application-side ceiling, not a payment method or OpenAI prepaid credit. OpenAI still bills the central API account separately.
