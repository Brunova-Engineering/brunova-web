# Decisions

- **Explicit; implemented:** Nginx terminates TLS, restricts hostnames, proxies to loopback, and replaces client-supplied forwarding addresses.
- **Explicit; implemented:** The container runs as a non-root user with a read-only filesystem.
- **Explicit; pending human acceptance:** Acquisition has four primary daily workflows; System status is secondary. Portal acceptance does not automatically authorize recurrence.
- **Inference; current status UNKNOWN:** The excerpts do not establish whether pending human visual and Portal acceptance occurred after their documented reviews.

## Evidence

- `docs/operations/PRODUCTION_DEPLOYMENT.md`
- `Dockerfile`
- `docker-compose.yml`
- `docs/qa/INCREMENT_7EC5_HUMAN_ACCEPTANCE_CLOSURE.md`
- `docs/design/PHASE_8_2_HOMEPAGE_REFINEMENT.md`
