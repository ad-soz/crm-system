---
inclusion: always
---

# Repository structure

```
client/src/
  components/   UI by feature (analyse, appearance, audit, backups, contacts, dashboard,
                deals, forms, reports, schema, settings, tasks) and ui/ primitives
  pages/        route-level pages
  context/ hooks/ lib/ types/ test/
server/src/     one NestJS module per feature: analyse, appearance, audit, auth, backups,
                branding, companies, contacts, dashboard, deals, import-export, people,
                permissions, prisma, reference-data, reports, role-profiles, schema, search,
                setup, stage-rules, tasks, users
server/prisma/  schema.prisma, migrations/, seed.ts, sqlite-migrations-archive/ (historical)
server/test/    e2e specs and helpers
server/scripts/ reset-password.ts, set-password.ts
scripts/        PowerShell service and backup tools, docker-entrypoint.sh
docs/           project documentation (PROJECT.md is the full product description)
```

## Where things go
- New feature: a server module in `server/src/<feature>` plus components in `client/src/components/<feature>`.
- Unit tests sit beside the code. E2E tests go in `server/test`.
- Generated or ignored folders: `node_modules`, `dist`, `logs`, `*.db`. Do not edit them.
- Long-form documentation belongs in `docs/`. Keep the root to `README.md` and deployment files.
