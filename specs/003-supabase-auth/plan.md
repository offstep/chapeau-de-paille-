# Plan: Supabase Auth integration

1. Create a dedicated Supabase Auth project without changing existing Supabase projects.
2. Replace the Neon browser SDK with a pinned Supabase JS client.
3. Validate browser session tokens on the API through Supabase Auth.
4. Add a Neon profile table and preserve the separate role-assignment table.
5. Configure public Vercel build variables and API verification variables.
6. Inject the public Supabase project configuration into the GitHub Pages build.
7. Run frontend build and backend tests, then open a review PR.
8. Verify Supabase redirect URLs and perform end-to-end account lifecycle tests before production approval.

## Security boundaries
- Publishable key only in browser builds.
- No service-role/secret key in frontend or repository.
- Roles are sourced exclusively from Neon `app_user_roles`.
- Signup creates an identity/profile, not an application privilege.
- Neon remains the application data store.
