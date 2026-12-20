# Central OpenAI usage gateway

All agents share one server-side OpenAI API connection. Agents never receive the API key and cannot select their own identity, quota, or pricing.

## Request flow

1. Neon Auth authenticates the user.
2. The backend resolves the authenticated user to one active agent through `agent_runtime_identities`.
3. The backend validates the model, input size, mission ID, and output-token ceiling.
4. Neon atomically reserves the maximum estimated cost against both global and agent monthly budgets.
5. The backend calls the OpenAI Responses API with `store: false`.
6. The backend reads authoritative `usage.input_tokens` and `usage.output_tokens`.
7. Neon settles the reservation and appends the actual cost to the existing `ai_usage_events` ledger.
8. The agent receives the response and its usage summary.

Quota checks, database reads/writes, authentication, and ordinary notifications do not consume OpenAI model tokens. Only model requests (and separately billed provider tools, if later enabled) incur model/API charges.

## Server configuration

- `OPENAI_API_KEY`: secret in the hosting provider's secret manager only.
- `DATABASE_URL`: Neon connection string.
- `OPENAI_MODEL_PRICING_JSON`: server-side rates in micro-USD per million tokens. Example for tests only:
  `{"gpt-test":{"inputRateMicroUsdPerMillion":1000000,"outputRateMicroUsdPerMillion":2000000}}`.

Never use test prices in production. Verify model prices against current OpenAI documentation and update the configuration when prices change.

## Agent identity

Create an agent row with an actual UUID in `agents`, then map the Neon Auth user to that agent in `agent_runtime_identities`. The mapping must be assigned by a trusted administrator. A client-supplied agent ID is ignored.

## Budgets

Both `ai_usage_global_budget` and `ai_usage_agent_budgets` are disabled by default. The President can manage them through the authenticated administration API: `GET /api/ai/budgets`, `PUT /api/ai/budgets/global`, and `PUT /api/ai/budgets/agents/:agentId`. The President also associates Neon Auth users with active agent records through `PUT /api/ai/identities`. Every change is written to `audit_events`. Budget values are integer micro-USD, and allowed models must exist in the server-side pricing configuration. No agent or technical admin can change these settings.

Amounts use integer micro-USD: 1 USD = 1,000,000 micro-USD. Reservations are atomic and outstanding reservations survive month rollover until settled or released.

## Important limits

- Input payload: 96 KiB maximum.
- Output ceiling: 8,192 tokens maximum per request.
- Text input estimation is conservative; actual provider usage is authoritative.
- Failed provider calls release reservations. If OpenAI succeeds but settlement fails, the reservation remains open for reconciliation.
- This gateway covers model token charges only. Hosted tools, image generation, web search, and other separately billed services need their own cost accounting before being enabled.
- The API key is not exposed to agents. Payment/recharge of the OpenAI account remains separate from agent quotas.
- The migration must be applied to the intended Neon environment before activation. No database migration is applied automatically by this code change.
