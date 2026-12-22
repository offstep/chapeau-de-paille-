# Plan: Signup no-op repair

1. Keep the current Neon Auth Better Auth client and documented `signUp.email` API.
2. Make `main.js` the single owner of registration mode and form-field visibility.
3. Surface native validation feedback and distinguish account creation from post-signup session activation.
4. Keep the password visibility control in its lightweight UI module.
5. Validate syntax/build/tests and inspect a preview before requesting merge.

## Scope boundaries
- No Neon schema changes.
- No account deletion, role assignment, or privilege changes.
- No production secrets or auth configuration changes.
- No automatic deployment to production before review.
