# Decisions

## Checkout review (2026-12-18)

The documented branch flow is feature to develop to main. Main is the production approval line. Application images use a non-root, read-only runtime and keep persistent product state in their owning backend.

This review uses the checked-out source and its cited contracts. A live deployment or enrolled runtime requires its own target readback. Existing dated entries retain their original status and provenance.

## Source evidence

- [README.md](../../README.md)
- [AGENTS.md](../../AGENTS.md)
- [package.json](../../package.json)
- [docker-compose.yml](../../docker-compose.yml)
- [Dockerfile](../../Dockerfile)
- [docs/operations/PRODUCTION_DEPLOYMENT.md](../../docs/operations/PRODUCTION_DEPLOYMENT.md)
- [tests/e2e/acquisition-mobile.config.ts](../../tests/e2e/acquisition-mobile.config.ts)
- [tests/e2e/acquisition-mobile.spec.ts](../../tests/e2e/acquisition-mobile.spec.ts)
- [tests/e2e/brunia-mobile.config.ts](../../tests/e2e/brunia-mobile.config.ts)
- [tests/e2e/brunia-mobile.spec.ts](../../tests/e2e/brunia-mobile.spec.ts)
- [tests/e2e/chambascout-mobile.config.ts](../../tests/e2e/chambascout-mobile.config.ts)
- [tests/e2e/chambascout-mobile.spec.ts](../../tests/e2e/chambascout-mobile.spec.ts)
- [.github/workflows/production.yml](../../.github/workflows/production.yml)
