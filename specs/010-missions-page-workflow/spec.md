# Feature Specification: Missions Page Workflow

**Branch**: `feat/missions-page-create-flow`
**Status**: Approved for implementation
**Method**: Spec Kit — specify → plan → tasks → implement → verify

## Problem

The dedicated Missions navigation page is currently a read-only generic data list. It displays an empty state but provides no way to create a mission, even though the backend already supports mission creation and the Command Center contains a separate creation form.

## Outcome

Make the dedicated Missions page a usable mission-management workspace while reusing existing backend routes and preserving the institutional routing model.

## Functional requirements

- **FR-001**: Show a clearly visible “Créer une mission” action on the Missions page, including when there are zero records.
- **FR-002**: The creation form must collect a title, objective, optional instructions, priority, optional project, optional preferred pole and required capabilities.
- **FR-003**: New missions are created with status `proposed`. Creating a mission must not launch an agent, call an AI provider, consume tokens or dispatch tools.
- **FR-004**: If no pole is selected, the interface must communicate that the Prime Minister will choose the appropriate pole.
- **FR-005**: Existing missions must be listed with status, priority and progress, and may be edited using the existing authenticated update route.
- **FR-006**: A proposed or approved mission may be explicitly submitted to the existing Prime Minister routing endpoint. The interface must not silently route a mission on creation.
- **FR-007**: Show truthful loading, empty, error and success states. A successful state may be shown only after backend confirmation.
- **FR-008**: Reuse existing API routes, authentication, server-side authorization and audit behavior. No schema migration or new backend permission is in scope.

## Acceptance criteria

- **AC-001**: An authorized user can open Missions and see the creation action even when the backend returns an empty list.
- **AC-002**: A valid mission is persisted through `POST /api/missions` and appears after refresh.
- **AC-003**: Invalid or unauthorized writes display the backend error and do not show success.
- **AC-004**: Creating a mission does not trigger routing or execution.
- **AC-005**: Editing uses `PUT /api/missions/:id`; routing uses the explicit `POST /api/missions/:id/route` action.
- **AC-006**: The page remains responsive on mobile and desktop.
