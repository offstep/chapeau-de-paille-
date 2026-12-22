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
- Definitive provider rejections (4xx except timeout) release reservations. Transport errors, timeouts, provider 5xx, unreadable success responses and settlement failures remain open for reconciliation.
- This gateway covers model token charges only. Hosted tools, image generation, web search, and other separately billed services need their own cost accounting before being enabled.
- The API key is not exposed to agents. Payment/recharge of the OpenAI account remains separate from agent quotas.
- The migration must be applied to the intended Neon environment before activation. No database migration is applied automatically by this code change.


## Identités techniques des agents (sans adresse e-mail)

Les agents logiciels n'ont pas besoin de compte Neon Auth, de Gmail ni d'adresse e-mail personnelle. Le runtime s'authentifie avec un credential de service propre à l'agent.

- Le Président crée un credential via `POST /api/ai/credentials` avec `agentId`, un libellé facultatif et `expiresInDays` (1 à 365, 90 par défaut).
- Le secret `cpa_...` est renvoyé une seule fois. Le backend ne conserve que son empreinte SHA-256 ; le secret doit être stocké dans le gestionnaire de secrets du runtime, jamais dans le navigateur ni dans le dépôt.
- Le runtime envoie `Authorization: Bearer cpa_...` à `POST /api/ai/responses`. L'agent est déterminé par le credential ; tout `agentId` fourni dans le corps est ignoré.
- Le Président consulte l'inventaire via `GET /api/ai/credentials` (métadonnées uniquement, sans hash ni secret), puis révoque via `POST /api/ai/credentials/revoke` et `credentialId`.
- Chaque credential possède obligatoirement une expiration : 90 jours par défaut, configurable de 1 à 365 jours. Le schéma interdit les dates nulles. Chaque credential est limité à un agent actif. Les quotas et modèles autorisés restent appliqués par le gateway central.

Les anciennes liaisons Neon Auth restent disponibles pour compatibilité avec des comptes humains ayant le rôle Agent, mais elles ne sont plus une condition pour créer ou exécuter un agent technique. Aucun compte e-mail n'est créé automatiquement.


## Operator reconciliation

Ambiguous reservations are never released automatically. The President can inspect reservations that have remained open beyond a chosen age:

- `GET /api/ai/reconciliation?olderThanMinutes=15&limit=100`
- `POST /api/ai/reconciliation/:reservationId/settle`
- `POST /api/ai/reconciliation/:reservationId/release`

Settlement requires the provider's authoritative input/output token counts, the actual input/output costs in integer micro-USD, a provider response/request ID and written evidence. The API settles the original reservation, appends the usage ledger event, records the resolution evidence and writes the audit event in one database transaction.

Release is deliberately stricter: it requires an explicit evidence category (`provider_confirmed_not_processed` or `operator_verified_no_charge`) and written supporting evidence that the provider did not process or bill the request. A timeout alone is not evidence. Never release a reservation merely because it is old.

Both operations lock the reservation row and reject already-resolved reservations. The list endpoint is read-only and never changes accounting. Evidence must not contain API keys, credentials, personal data or other secrets. The additive schema change is `migrations/008_ai_usage_reconciliation.sql`; it must be applied and validated in an isolated Neon branch before production use.


## Inference idempotency

Every `POST /api/ai/responses` call MUST include an `Idempotency-Key` header (8–128 characters from `A-Z a-z 0-9 . _ : -`). Keys are scoped to the server-resolved agent identity. The backend hashes the normalized request parameters and rejects reuse of a key with different content.

- A completed request returns the stored normalized response and does not call OpenAI again.
- A request already processing returns HTTP 409; clients must not create a new key merely because the request is slow.
- An ambiguous provider outcome (transport failure, timeout, 408/5xx, unreadable success, or failed settlement) is durably marked and returns HTTP 409 on every replay. It is never automatically dispatched again.
- A definitive provider rejection is recorded as failed after the reservation is released. A genuinely new attempt requires a new key.
- The idempotency record is persisted before quota reservation/provider dispatch. A crash can leave a processing record; this intentionally blocks redispatch until an operator investigates it.
- Migration `010_ai_inference_idempotency.sql` creates the durable per-agent key registry. Apply and validate it in an isolated Neon branch before any deployment.

The guarantee is **at-most-one application-level provider dispatch per agent/key**, not exactly-once delivery by the provider. A completed response is replayable; an ambiguous response is blocked for manual reconciliation. Never retry an ambiguous request with a fresh key unless an operator has established that the original provider request was not processed or billed.


## Stale idempotency recovery

President-only endpoints expose a read-only inventory and an explicit recovery action:

- `GET /api/ai/idempotency/recovery?olderThanMinutes=15&limit=100` lists stale claims still marked `processing`. It does not mutate state.
- `POST /api/ai/idempotency/recovery?olderThanMinutes=15&limit=100` locks candidates with `FOR UPDATE SKIP LOCKED`, updates each state and writes its audit event in one transaction.
- A stale claim with no attached reservation is marked `failed`. The provider dispatch path cannot have been reached because reservation creation and attachment commit before dispatch.
- A stale claim with an attached reservation is marked `ambiguous`; its reservation remains untouched and must go through evidence-backed usage reconciliation.
- Concurrent recovery workers skip rows already locked by another worker. Audit failure rolls back all state changes in the batch.
- Recovery never calls the provider, never releases budget and never re-enables a key for dispatch. Clients must use a new key only for a genuinely new operation after the previous one has been investigated.


### Isolated PostgreSQL validation (2026-12-22)

Migration 010 was applied and schema-verified on the isolated Neon child branch `ai-idempotency-concurrency-validation` (parent: `ai-usage-governor-validation`). Real concurrent sessions verified:
- Two simultaneous inserts for the same agent/key produced exactly one inserted claim; the competing transaction observed the existing row.
- When the first claimant transaction failed and rolled back after holding the unique-key conflict, the waiting second transaction inserted successfully.
- Two concurrent stale-recovery workers using `FOR UPDATE SKIP LOCKED` claimed different rows and both completed without overlap.
- All four synthetic idempotency rows were deleted and a follow-up query confirmed zero remaining test rows.

These tests ran only on the isolated Neon child branch. They do not establish production migration or provider readiness.

- Concurrent calls to the real `settle_ai_usage_reservation` function for one reservation produced one successful settlement and one rejected duplicate; exactly one usage event was written.
- Concurrent calls to `release_ai_usage_reservation` produced one successful release and one rejected duplicate.
- Both synthetic reservations and the single synthetic usage event were removed; a follow-up query confirmed zero remaining rows.
