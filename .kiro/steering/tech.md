---
inclusion: always
---

# Tech stack and commands

## Stack
- Monorepo with npm workspaces: `server` and `client`. Run commands from the repo root.
- Server: NestJS 10, TypeScript, Prisma 5.22, Passport JWT auth, class-validator. SQLite by default (`DATABASE_URL=file:...`). A PostgreSQL migration exists only on the unfinished local `postgres` branch.
- Client: React 18, Vite 5, TypeScript, Tailwind 3, TanStack Query, React Router 6, react-hook-form with zod, shadcn-style components in `client/src/components/ui`.
- Tests: Jest (server unit `*.spec.ts` in `src`, e2e `*.e2e-spec.ts` in `server/test`), Vitest and Testing Library (client, `*.test.tsx` next to the component).
- Hosting: Docker image deployed to Render with a persistent disk at `/app/data`. CI is `.github/workflows/docker-build.yml`.

## Commands (repo root)
- `npm run dev`: server and client together.
- `npm run build`: builds both. Run it before saying a change is finished.
- `npm test`: server and client unit tests.
- `npm run test:e2e -w server`: server e2e tests (`server/test/run-e2e.ps1` is the Windows runner).
- `npx prisma generate --schema server/prisma/schema.prisma`: needed after `npm ci`, because install scripts are not run automatically.
- Schema changes need a migration. See the DEPLOYMENT steering file.

## Conventions
- Match the style of the surrounding code. Do not add dependencies without asking.
- Add or update tests next to the code you change.
- Secrets live in `server/.env` (gitignored). Never commit or print them.
- `product.md` says the app must always run. Keep `main` buildable and tests passing.
- Windows and PowerShell are the dev environment. Use PowerShell syntax in commands.
