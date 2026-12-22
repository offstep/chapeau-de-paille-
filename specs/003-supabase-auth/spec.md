# Specification: Supabase Auth for Chapeau de paille

## Goal
Move account identity, sign-up, sign-in, password recovery, and session management from Neon Auth to the new Supabase project. Keep Neon as the application database and authorization store.

## Architecture
- Supabase Auth owns credentials, email confirmation, password recovery, and session tokens.
- The browser uses the pinned `@supabase/supabase-js` SDK with only the publishable key.
- The API validates bearer tokens against the Supabase Auth `/auth/v1/user` endpoint.
- Neon stores application profiles in `app_users` and role assignments in `app_user_roles`.
- Roles are never derived from user metadata and are never automatically granted at signup.

## Acceptance criteria
- [x] Email/password sign-up and sign-in use Supabase Auth.
- [x] Password reset uses Supabase Auth recovery and update-user flows.
- [x] API rejects missing/invalid sessions and fails closed when Supabase server configuration is missing.
- [x] A first authenticated `/api/me` request creates/updates a Neon profile.
- [x] Account administration reads profiles from Neon and role assignment remains server-authorized.
- [x] No Supabase secret/service-role key is sent to the browser.
- [x] No application role is granted automatically during registration.
- [ ] Supabase Auth redirect allowlist is verified for Vercel and GitHub Pages origins.
- [ ] End-to-end signup, email confirmation, sign-in, password recovery, and role activation are verified in production.
