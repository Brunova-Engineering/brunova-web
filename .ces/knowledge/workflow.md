# Workflow

Local development uses Node 24, Corepack, and pinned pnpm. Documented quality gates cover formatting, lint, typecheck, unit tests, Playwright, production build, bundle reporting, and Lighthouse. Docker is the production build and runtime boundary; deployment follows the production approval gate and deployment script. Visual capture scripts exercise routes, themes, viewport sizes, and contact states.

## Evidence

- `README.md`
- `package.json`
- `playwright.config.ts`
- `scripts/capture-phase8-visuals.mjs`
- `docs/operations/PRODUCTION_DEPLOYMENT.md`
