# Tasks: Custom API Security Hardening

- [x] Specify SSRF, DNS-rebinding and special-use address threat model.
- [x] Replace unpinned fetch with pinned HTTPS transport using validated DNS answers.
- [x] Reject mixed public/private DNS answers and special-use IPv4/IPv6 ranges.
- [x] Preserve TLS SNI and certificate verification against the provider hostname.
- [x] Disable redirects by using a transport that does not follow them.
- [x] Enforce timeout and response byte limit at the transport layer.
- [x] Add deterministic tests for IPv4/IPv6 blocks, DNS answer changes, pinning and response limits.
- [ ] Run full test suite and syntax checks locally/CI on the updated PR head.
- [ ] Independent review of special-use IP range policy and HTTPS lookup pinning.
- [x] Add persistent database-backed rate limiting for provider connectivity/model discovery endpoints (8 requests per actor/connection/action per minute; hashed bucket identifiers).
- [x] Add route-level negative tests proving agents and technical admins cannot create, test or discover custom providers.\n- [ ] Complete custom-provider mission runtime authorization and budget-gate integration.
- [ ] Reassess production egress enablement only after all security and runtime acceptance criteria pass.
