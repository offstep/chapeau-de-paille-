# Feature Specification: Public Account Registration and Admin Activation

**Feature branch:** `feat/3d-headquarters-city`  
**Status:** Draft for implementation  
**Date:** 2026-12-20

## Problem

The sign-in screen only exposes email/password login and password reset. The former President identity was removed from Neon Auth, so a new operator cannot create an account from the site.

## Goals

- Let a visitor create a Neon Auth account from the existing login screen using name, email, and password.
- Preserve the existing sign-in and password-reset flows.
- Keep new accounts unprivileged until an authorized operator assigns a role.
- Allow the subsequently assigned `admin` account to access the command centre and manage user-role assignments.
- Preserve the distinction between technical administration and constitutional presidential authority.

## User stories

### P1 — Create an account
As a new operator, I can switch from sign-in to registration, enter my name, email, and password, and create an account without receiving a password-reset email.

Acceptance scenarios:
1. Given the login screen, when I choose “Créer un compte”, the form displays name, email, and password fields.
2. Given valid details, when I submit, Neon Auth creates one account and returns an authenticated session.
3. Given an invalid or already-used email, the UI displays a safe error and does not claim success.
4. The form validates a minimum password length of eight characters and requires a non-empty name and valid email.

### P1 — Wait for role activation
As a newly registered user, I remain blocked from the command centre until a trusted operator assigns an active role.

Acceptance scenarios:
1. A new account without an `app_user_roles` assignment receives an explicit pending-activation message.
2. The account cannot call protected APIs while unassigned.
3. Refreshing after an authorized role assignment allows the user to enter without registering a second account.

### P1 — Admin access
As the technical administrator, I can enter the command centre and manage user roles.

Acceptance scenarios:
1. An active `admin` account can enter the UI and open account management.
2. The `admin` role can manage account assignments.
3. The `admin` role does not inherit presidential-only powers such as deciding proposals, approving major investments, executing wallet requests, or stopping operations.
4. The server remains the authority for every permission check.

## Functional requirements

- FR-001: Provide a visible registration mode on the existing login screen.
- FR-002: Use Neon Auth's supported `signUp.email({name,email,password})` client method.
- FR-003: Do not add any client-side role field or role self-assignment endpoint.
- FR-004: Newly created accounts remain `unassigned` until a trusted operator activates them.
- FR-005: Support `admin` as a valid technical role.
- FR-006: Only `president` and `admin` can manage account roles; the `admin` role is not authorized for presidential-only actions.
- FR-007: Keep sign-in, password reset, session restoration, and sign-out behavior working.
- FR-008: Remove hard-coded former-President email values from the registration/login UI.

## Security and edge cases

- Signup is not proof of authority; never trust client metadata for roles.
- Duplicate emails and provider errors must be displayed without exposing sensitive server details.
- An unassigned or suspended user must not see the command centre.
- The old role assignment may remain as an orphaned row after identity deletion; it must not grant access to a different user.
- The admin role must not be included in presidential-only grants.
- No database or production mutation is part of the signup request itself.

## Out of scope

- Public self-service assignment of `admin`.
- Email verification or password-reset redesign.
- Passkeys/biometrics.
- Merging existing pull requests or deploying to production.

## Success criteria

- A new user can complete registration through the UI without a reset email.
- A newly created account is denied protected access until explicitly activated.
- After the account receives `admin` and `active`, login and account management work.
- Automated tests prove admin can manage users but cannot perform presidential-only decisions.
