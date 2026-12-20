---
inclusion: always
---

# Workflow

## Commit and push after a successful build

After a change builds successfully (`npm run build` from the repo root) and its tests pass, commit it and push to `origin main` without asking first. Pushing to `main` deploys the published app on Render.

- Before pushing, note the commit currently on `origin/main` so the change can be backed out with `git revert <commit>` and a push.
- Don't push if the build fails, or if tests fail for a reason caused by the change. Tests that were already failing before the change don't block a push, but mention them.
- Never force-push.

## Testing

- Run server e2e tests only with `server\scripts\run-e2e.ps1`, which uses a throwaway database. Running `npx jest --config ./test/jest-e2e.json` directly uses `server/.env`, which points at the local CRM database.

## Explanations

- Don't include simple tree or hierarchy diagrams in explanations. Describe structures in words.

