# Implementation Plan: Custom API SSRF and DNS-Rebinding Hardening

## Design

1. Replace the implicit global-fetch path with a Node HTTPS transport that accepts a validated IP address.
2. Resolve the provider hostname immediately before each request; reject the entire answer set if any A/AAAA record is not globally routable.
3. Connect to one address from that validated set using a custom DNS lookup callback. Keep the original hostname for TLS SNI and certificate validation.
4. Use a positive global-unicast policy implemented with explicit special-use range blocks, including IPv4-mapped IPv6.
5. Preserve no-redirect behavior by using the low-level HTTPS client (which does not auto-follow redirects).
6. Keep strict timeout and response-size limits; destroy the request when the byte limit is exceeded.
7. Inject resolver and transport in unit tests so tests never contact external providers.

## Threat model

- Attacker controls provider URL or DNS zone.
- Attacker changes DNS answers between validation and connection (rebinding).
- Attacker returns mixed public/private A/AAAA answers.
- Attacker returns redirects to loopback, cloud metadata or private network targets.
- Attacker returns oversized bodies, slow responses, malformed JSON or errors containing credentials.
- Defenses: URL policy, all-answer validation, address pinning, TLS hostname verification, no redirects, timeout, byte cap, sanitized error mapping and isolated tests.

## Verification

- Unit tests for special-use IPv4/IPv6 blocks and DNS rebinding.
- Review the HTTPS transport's lookup callback and TLS servername behavior.
- Run `npm test`, `npm run check`, and CI on the exact PR head.
- Do not merge or deploy until remaining provider runtime and backend authorization tasks are complete.
