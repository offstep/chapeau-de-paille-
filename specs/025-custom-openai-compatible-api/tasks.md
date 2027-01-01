# Tasks: Custom API SSRF, DNS-Rebinding and Runtime Hardening

- [x] Specify SSRF, DNS-rebinding and special-use address threat model.
- [x] Replace implicit fetch with pinned HTTPS transport using validated DNS answers.
- [x] Reject mixed public/private DNS answers and special-use IPv4/IPv6 ranges.
- [x] Preserve TLS SNI and certificate verification against the provider hostname.
- [x] Disable redirects by using a transport that does not follow them.
- [x] Enforce timeout and response byte limit at the transport layer.
- [x] Add deterministic tests for IPv4/IPv6 blocks, DNS answer changes, pinning and response limits.
- [x] Run complete CI on the current PR head (latest result must be checked after each push).
- [ ] Obtain independent review of special-use IP range policy and HTTPS lookup pinning.
- [x] Add persistent database-backed rate limiting for provider connectivity/model discovery endpoints (8 requests per actor/connection/action per minute; hashed bucket identifiers).
- [x] Add route-level negative tests proving agents cannot create or test custom integration providers; technical admins retain the existing MANAGE_INTEGRATIONS permission.
- [x] Adapt the custom provider to the existing adapter contract for President-only direct AI conversations; map vault credentials and normalize the response shape.
- [x] Rate-limit custom model discovery and direct conversation inference; support provider model IDs up to 160 characters, including slash-separated names.
- [x] Fail closed for custom-provider agent tool execution until mission budget reservation, usage settlement and authorization are integrated.
- [ ] Complete custom-provider mission/agent runtime authorization and budget-gate integration. Direct conversations are supported; agent mission execution is intentionally not enabled.
- [ ] Reassess production egress enablement only after all security and runtime acceptance criteria pass.
