# Feature Specification: Integration Connection Test Feedback

**Feature Branch**: `fix/integration-test-progress-modal`
**Created**: 2026-12-24
**Status**: Draft

## User Story

As a platform administrator, when I test an external provider connection, I need immediate and persistent visual feedback so I can tell whether the request is running, succeeded, or failed.

## Requirements

- **FR-001**: Clicking a connection's Test action opens a modal immediately.
- **FR-002**: While the backend request is pending, the modal shows an accessible loading indicator and an indeterminate progress animation.
- **FR-003**: The UI must not invent percentages or claim intermediate checks that the backend does not report.
- **FR-004**: On success, show the provider's returned confirmation message and refresh the connection list.
- **FR-005**: On failure, keep the modal open and show the actual error message returned by the API client.
- **FR-006**: Prevent duplicate actions while a connection test is running.
- **FR-007**: The modal cannot be dismissed while the request is pending; it can be closed after success or failure.

## Acceptance Scenarios

1. Given a saved connection, when the administrator clicks Test, then the modal appears immediately and indicates that the provider is being contacted.
2. Given the provider responds successfully, when the request completes, then the modal displays the returned success message and the connection list refreshes.
3. Given the provider rejects the key, times out, or the backend returns an error, when the request completes, then the modal displays the error and offers a close action.
4. At no point does the UI display a fabricated percentage or claim an unobserved backend stage.
