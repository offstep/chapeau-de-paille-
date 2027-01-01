# Reliable mission execution

## Inngest

The API exposes the Inngest HTTP handler at `/api/inngest`. The app registers
`chapeau/mission.routed` and executes one queued mission through the existing
mission worker. The existing immediate worker path remains active when Inngest
is not configured, so deployments without Inngest credentials retain their
current behavior.

Configure these Vercel environment variables for the backend project:

- `INNGEST_EVENT_KEY`: event key from the Inngest app.
- `INNGEST_SIGNING_KEY`: signing key used to authenticate Inngest requests.

After deploying, sync/register the app endpoint
`https://chapeau-de-paille.vercel.app/api/inngest` in the Inngest dashboard.
Confirm that `execute-commanded-mission` is registered before relying on
durable dispatch.

The function intentionally uses zero automatic retries. Mission inference may
be billable, and the existing worker handles failures and idempotency. Do not
enable automatic retries around inference without reviewing the provider
idempotency and reconciliation guarantees.

## Sentry

Configure `SENTRY_DSN` in the backend Vercel project. The server initializes
Sentry only when this value is present and captures unhandled server errors
(HTTP 5xx). Personal data collection is disabled with `sendDefaultPii: false`.

After setting the DSN, redeploy the backend and verify that a controlled test
exception appears in the correct Sentry project. Do not expose the DSN in
client-side dashboard variables.
