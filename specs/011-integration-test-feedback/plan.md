# Implementation Plan: Integration Connection Test Feedback

## Summary

Add immediate, accessible feedback to the existing synchronous provider connection test action. Keep the backend contract unchanged and represent progress as indeterminate because the backend returns only a final result.

## Technical Context

- Frontend: React + TypeScript in `dashboard-integration/overrides`.
- Existing API: `api.integrations.test(connectionId)`.
- Backend: `POST /api/connections/:id/test`, returning a final status and message.
- No schema, credential, provider, or billing changes.

## Design

1. Add a local test-dialog state to `IntegrationsPage`.
2. Replace the generic action wrapper for Test with a dedicated handler that opens the modal before awaiting the API call.
3. Show an indeterminate spinner/progress bar while the request is pending.
4. Show the actual returned success or error message after completion.
5. Refresh the connection list after a successful test.
6. Leave all other integration actions unchanged.

## Risks

- The current API does not stream backend sub-steps; the UI must remain indeterminate.
- A missing provider adapter will be surfaced as the backend's explicit error rather than presented as a loading failure.
