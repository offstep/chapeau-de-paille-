# Feature Specification: Custom OpenAI-Compatible API Security Hardening

**Feature Branch**: `feat/custom-openai-compatible-api-gpt6-20270101`
**Date**: 2027-01-01
**Status**: In progress

## Security problem statement

A user-configured provider URL is an untrusted network destination. Validating DNS and then using ordinary `fetch` leaves a time-of-check/time-of-use gap: the HTTP client can resolve the hostname again and connect to a private address. A deny-list that misses special-use IPv4/IPv6 ranges can also permit SSRF to internal or non-global destinations.

## User stories

1. As a platform operator, I can register only HTTPS provider endpoints that resolve exclusively to globally routable unicast addresses.
2. As a platform operator, each outbound request connects to an address that was itself validated, without a second uncontrolled DNS resolution.
3. As a platform operator, redirects, private/reserved address ranges, oversized responses and long-running connections are rejected.
4. As a user, provider connectivity checks never invoke paid inference and never expose my API key or raw upstream errors.

## Requirements

- **SEC-001**: Require HTTPS, reject URL credentials, query strings, fragments, non-standard ports, literal IP hosts and local hostnames.
- **SEC-002**: Resolve all A/AAAA answers and reject the hostname if any answer is not globally routable unicast.
- **SEC-003**: Pin the outbound TLS socket to an address from the validated DNS answer set; preserve hostname SNI and certificate verification.
- **SEC-004**: Block private, loopback, link-local, shared, documentation, benchmarking, multicast, reserved, IPv4-mapped IPv6, IPv6 ULA, transition and other special-use ranges.
- **SEC-005**: Do not follow redirects. Never forward credentials to a redirect target.
- **SEC-006**: Bound connection time and response bytes; abort oversized responses.
- **SEC-007**: Never log or return API keys, authorization headers, or raw provider error bodies.
- **SEC-008**: Connectivity test uses GET /models only; no completion request.
- **SEC-009**: Tests use injected DNS and transport implementations and must not make real network/provider calls.

## Acceptance criteria

- DNS answers containing a single private/reserved address are rejected.
- Transport receives the exact validated IP and connects with the original hostname for TLS.
- Redirect responses fail as upstream errors and are never followed.
- Tests cover IPv4 and IPv6 special-use ranges, DNS answer changes, response-size limits, timeout/error redaction, and GET-only connectivity checks.
- No production egress is enabled until security tests and CI pass.
