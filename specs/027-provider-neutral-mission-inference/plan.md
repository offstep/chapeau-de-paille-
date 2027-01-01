# Implementation Plan: Provider-Neutral Mission Inference

## Architecture

1. **Persist explicit mission execution selection**
   - Add nullable provider connection reference and model selection to mission execution configuration.
   - Enforce selection through authorized API operations; do not accept provider credentials or pricing from clients.
   - Existing missions without a selection remain non-dispatchable.

2. **Create a provider-aware usage ledger**
   - Extend reservations with provider ID, connection reference and immutable input/output rate snapshot.
   - Keep model allow-lists unambiguous using a canonical provider/model key.
   - Make reservation and settlement atomic with existing agent and mission budget checks.
   - Preserve unlimited global spend while retaining global enable/disable, per-agent caps and mission caps.

3. **Add a provider-neutral inference gateway**
   - Claim idempotency before reservation and include provider/connection/model in the request hash.
   - Resolve the active integration connection and decrypt its secret only on the server.
   - Dispatch through the registered adapter; normalize usage from provider response formats.
   - Settle actual usage from the stored rate snapshot. Never infer zero cost from missing usage.
   - Quarantine ambiguous outcomes and never automatically retry a possibly billed request.

4. **Update the mission worker**
   - Load the persisted selection from the claimed mission, not environment defaults.
   - Reject absent or invalid selection before any provider dispatch.
   - Retain one item per invocation, lease controls, audit records and text-only scope.

5. **Update UI and tests**
   - Add explicit provider connection and model selectors to mission create/edit flow.
   - Display missing pricing, inactive connection and budget-denial states.
   - Add unit, migration, route, worker and end-to-end tests.

## Non-functional constraints

- Never expose decrypted credentials or vault ciphertext to the browser.
- No provider network request before successful identity and budget reservation.
- No redirects; preserve the custom adapter's HTTPS-only, public-address validation and pinned DNS behavior.
- No paid test-connection call; model discovery remains a rate-limited GET.
- No automatic provider fallback.
