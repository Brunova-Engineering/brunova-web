# Architecture

## Checkout review (2026-12-18)

Brunova Web is a Next.js application for the public site and authenticated product portals. Same-origin server routes delegate to Portal Backend and product services. The standalone production image runs behind the trusted HTTPS proxy.

- package.json declares brunova-web, 0.1.0, engines {"node": ">=24 <25", "pnpm": ">=11 <12"}, package manager pnpm@11.22.0.

The inspected checkout separates `.agents`, `.github`, `.hallmark`, `app`, `components`, `content`, `deploy`, `docs`, `hooks`, `lib`, `postman`, `public`, `scripts`, `tests`.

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
