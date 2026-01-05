# Repository Guidelines

## Project Structure & Module Organization
Core product code lives in `frontend/`, a Next.js + TypeScript app with feature areas split across `components/`, `lib/`, and page routes in `pages/`. Automated tests sit under `frontend/__tests__/` with matching `unit`, `integration`, `e2e`, and `performance` folders. Shared reference material is in `docs/`, while operational scripts (health checks, env validation, composite test runs) reside in `scripts/`. Start any deeper research with `docs/AGENT_NOTES.md` and `AGENT_WORKFLOWS.md` for curated knowledge and coordination patterns. Historical backend experiments remain in `backend_archive_20250826/`; treat them as read-only context rather than active modules.

## Build, Test, and Development Commands
Run all commands from `frontend/` unless noted.
```bash
npm run dev           # Next.js dev server with hot reload
npm run build         # Production bundle plus type checks
npm run start         # Serve the optimized build locally
npm run lint          # ESLint across app and shared libs
npm run quality       # Type check, lint, format audit, and unit tests
# The primary CI/CD workflow is defined in .github/workflows/verify.yml
./scripts/test-runner.sh  # Repo-level wrapper for CI-equivalent suite
```

## Coding Style & Naming Conventions
Prettier (`.prettierrc.json`) enforces 2-space indentation, double quotes, trailing commas, and Tailwind class sorting. Keep React components and pages in PascalCase, hooks/utilities in camelCase, and config files in kebab-case where established. Prefer TypeScript types over interfaces for React props, and colocate component-specific styles within `styles/` using the same PascalCase naming. Always run `npm run lint` before pushing to catch accessibility and Next.js-specific rules.

## Testing Guidelines
Jest is configured via `jest.config.*` files; run targeted suites with `npm run test:unit`, `test:integration`, or `test:e2e`. Aim to maintain the repo’s 95%+ coverage baseline (`npm run test:ci` generates coverage reports under `frontend/coverage/`). Follow the folder layout shown in `frontend/TESTING.md`: name files `<module>.test.ts(x)` and keep shared fixtures in `__tests__/utils/`. For ad-hoc smoke checks, `npm run test:smoke` exercises production-critical flows.

## Commit & Pull Request Guidelines
Commit messages follow an imperative sentence with a capitalized verb, mirroring the existing log (e.g., `Fix PDF character encoding and TypeScript errors`). Keep commits scoped to a single concern and include relevant scripts or docs updates. Pull requests should describe the problem, solution, and test evidence; link Jira/GitHub issues when available and attach UI screenshots or PDF diffs for visible changes. Ensure CI is green and note any follow-up work in the PR description.

## Security & Configuration Tips
Use `.env.local.example` in `frontend/` as the source of truth for environment variables; never commit real keys. Run `npm run security:audit` after dependency updates and `./scripts/validate-environment.sh` before deploying to confirm required secrets. When working on PDF generation or external requests, sanitize user inputs (`dompurify`) and prefer server-side API routes for sensitive operations.
