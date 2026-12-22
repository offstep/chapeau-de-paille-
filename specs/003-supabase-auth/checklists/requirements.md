# Requirements checklist

- [x] Identity provider is Supabase Auth.
- [x] Neon remains the application database.
- [x] Only publishable Supabase key is exposed to the browser.
- [x] Server-side session verification uses Supabase Auth.
- [x] Application roles remain separate from authentication identity.
- [x] No automatic admin/president role assignment.
- [x] New database profile table is additive and preserves existing role rows.
- [ ] Redirect allowlist and email delivery are validated.
- [ ] Production end-to-end tests pass.
