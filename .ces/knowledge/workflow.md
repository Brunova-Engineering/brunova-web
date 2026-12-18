# Workflow

## Checkout review (2026-12-18)

Use the format, lint, typecheck, unit, E2E and build scripts from package.json. Review rendered desktop and mobile states when changing controls. Deployment follows the production gate and scripts/deploy.sh contract.

Declared validation entry points are listed below. Run the subset required by the change and its dependencies.

- `package.json` provides `build` via `next build`.
- `package.json` provides `lint` via `eslint . --max-warnings=0`.
- `package.json` provides `typecheck` via `tsc --noEmit`.
- `package.json` provides `test` via `vitest run`.
- `package.json` provides `test:watch` via `vitest`.
- `package.json` provides `test:e2e` via `playwright test`.
- `package.json` provides `format:check` via `prettier --check .`.

Focused regression entry points include `tests/e2e/acquisition-mobile.config.ts`, `tests/e2e/acquisition-mobile.spec.ts`, `tests/e2e/brunia-mobile.config.ts`, `tests/e2e/brunia-mobile.spec.ts`, `tests/e2e/chambascout-mobile.config.ts`, `tests/e2e/chambascout-mobile.spec.ts`.

For CES maintenance, inspect `ces activation . --json`, read the relevant domain, update verified durable facts, run `git diff --check` and confirm scoped Git publication. Machine activation is registered independently for each checkout.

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
