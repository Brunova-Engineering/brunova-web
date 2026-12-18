# Conventions

## Checkout review (2026-12-18)

Use Node 24 and the pnpm version pinned in package.json. Keep session-bearing internal backend URLs trusted. Preserve localized routes, server-side authentication, bounded reads and CSRF-protected mutations.

Portable CES content is limited to the root routing instructions, `.ces/repository.json` and the six knowledge domains. `.ces/private/` is locally excluded by CES. Global model configuration and machine registry remain in the user CES home.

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
