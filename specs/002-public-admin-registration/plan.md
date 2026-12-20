# Implementation Plan: Public Registration and Admin Activation

## Architecture

- Frontend: existing Vite + vanilla JavaScript + `@neon/neon-js` client in `city-3d/`.
- Identity: existing Neon Auth Managed Better Auth email/password provider.
- Backend: existing Node.js ES modules API, JWT verification, and `app_user_roles` lookup.
- Authorization: central `ROLE` / `ACTION` policy in `src/domain/policy.mjs`.

## Decisions

1. Use the existing Neon Auth client method `neonAuth.signUp.email({ name, email, password })`; do not introduce a second auth provider.
2. A successful signup creates an identity only. It does not create an `app_user_roles` assignment and does not grant admin.
3. The account remains authenticated but sees a pending-activation state until a trusted operator assigns `admin` with status `active`.
4. Add `ROLE.ADMIN` as a technical administrator. Grant it `MANAGE_USERS` and ordinary report visibility, but do not add it to presidential-only actions.
5. The existing `president` role retains the existing authority. Admin is not a replacement President.
6. No public bootstrap endpoint, shared secret, email link, or client-supplied role will be added.

## Frontend changes

- `city-3d/index.html`: add name field, registration toggle, and mode-aware headings/actions.
- `city-3d/src/main.js`: implement signup mode, safe validation, pending activation, and allow active admin/president identities.
- `city-3d/src/style.css`: style the registration controls consistently and keep the mobile layout usable.

## Backend changes

- `src/domain/policy.mjs`: add `ROLE.ADMIN`; grant only the technical permissions described above.
- `test/policy.test.mjs`: cover allowed account management and denied presidential powers for admin.
- Keep JWT verification and DB assignment lookup unchanged; no assignment means unassigned.

## Verification

- `npm test`
- `npm run check`
- `npm --prefix city-3d run build`
- Review diff for hard-coded identity, client role assignment, and authorization regressions.

## Risks and rollback

- If Neon Auth signup returns no session, display a clear next-step message and preserve sign-in mode.
- If the frontend is deployed before the backend supports `admin`, the account remains blocked; deploy backend policy support first.
- Roll back by reverting the frontend and backend commits; no schema migration is required.
