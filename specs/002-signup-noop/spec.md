# Specification: Repair the public signup flow

## Problem
The GitHub Pages city frontend loads, but users report that account registration appears to do nothing or does not complete.

## Verified facts
- The production Neon Auth configuration enables email/password signup and does not require email verification.
- The canonical GitHub Pages origin `https://offstep.github.io` is in Neon Auth trusted origins.
- A read-only query against `neon_auth.user` found zero users at the time of diagnosis, so no registration attempt had created an account.
- The frontend currently splits registration-field synchronization across `main.js` and a second module, `auth-ui.js`.
- Browser-native form validation can prevent the submit event from firing; the current interface has no explicit field-level feedback for that case.
- The Better Auth SDK method `signUp.email({ name, email, password })` is documented by Neon.

## User stories
1. As a visitor, I can switch into registration mode and see the name field immediately.
2. As a visitor, invalid form fields produce visible feedback rather than an apparent dead click.
3. As a visitor, I receive a distinct success message once Neon Auth has created the account, even if subsequent automatic login fails.
4. Existing sign-in, password visibility, and password reset behavior remain intact.

## Acceptance criteria
- Registration mode controls the name field wrapper, input visibility, and required state in one place.
- Native validation errors are surfaced in the auth status area.
- A successful Neon signup is never reported as a failed signup solely because later session/API setup fails.
- No role is automatically granted by signup.
- No secret or privileged credential is added to frontend code.
- Existing city UI and sign-in behavior remain unchanged.
