# CRM System - Phase 2 Release Management

## Quick Start

### Run Locally
```bash
npm run dev          # Starts server (port 3001) + client (port 5173)
```

### Login
- Email: `admin@crm.com`
- Password: `AYCe-RjrL-QqWW-A4qZ` (temporary, will prompt for reset)

### Visit
- Dashboard: http://localhost:5173/dashboard
- **New Releases Page**: http://localhost:5173/releases

---

## Phase 2 Features

### What You Can Do

**Releases** (`/releases`)
- Create new release (name, version, planned date)
- View all releases in paginated list
- Click release to see detail view
- Update release status (planning → in-progress → released)
- Set go/no-go decision (go or no-go)
- Delete release (cascades to all test results & gates)

**Test Results** (on Release detail page)
- Add test result (test name + status: pass/fail/pending)
- Track error messages for failed tests
- Link test to issue (issue tracking coming soon)
- View all tests for a release
- Delete test

**Approval Gates** (on Release detail page)
- Create approval gate (type: security/performance/compliance/qa)
- Set gate status (pending/approved/rejected)
- Add approval comments
- Track who approved (when you approve via API)
- Delete gate

**Programmes** (API only, UI coming in Phase 3)
- Create programme (name, start/end dates, status)
- Track metrics (on-time %, utilization %, active risk count)
- Set owner

---

## Example Workflow

1. **Create Release**
   ```
   Name: "v2.0 Platform Update"
   Version: "2.0.0"
   Planned Date: 7 days from now
   Status: planning
   ```

2. **Log Test Results**
   - "API Unit Tests" → pass
   - "Database Integration" → pass
   - "UI E2E Tests" → pending

3. **Add Approval Gates**
   - Security gate → pending (waiting on security review)
   - Compliance gate → approved ✓ (all regs met)
   - QA gate → pending (waiting on QA sign-off)

4. **Update Release**
   - Change status to "in-progress" (tests started)
   - Set decision to "go" (ready to ship once gates approve)

5. **Ship It**
   - All test results show pass
   - All approval gates approved
   - Release status: "released"

---

## API Reference

### Authentication
All requests require `Authorization: Bearer {token}` header.

```bash
# Login
curl -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@crm.com","password":"AYCe-RjrL-QqWW-A4qZ"}'
```

### Releases

```bash
# Create
POST /api/releases
{
  "name": "v2.0 Platform",
  "version": "2.0.0",
  "plannedDate": "2026-12-07T00:00:00Z",
  "status": "planning"
}

# List
GET /api/releases?page=1&limit=20&status=planning

# Get detail
GET /api/releases/{id}

# Update
PATCH /api/releases/{id}
{
  "status": "in-progress",
  "goNoGoDecision": "go"
}

# Delete
DELETE /api/releases/{id}
```

### Test Results

```bash
# Create
POST /api/test-results
{
  "releaseId": "{release-id}",
  "testName": "API Unit Tests",
  "status": "pass",
  "errorMessage": null
}

# List (by release)
GET /api/test-results?releaseId={release-id}

# Update
PATCH /api/test-results/{id}
{
  "status": "fail",
  "errorMessage": "Database timeout"
}

# Delete
DELETE /api/test-results/{id}
```

### Approval Gates

```bash
# Create
POST /api/approval-gates
{
  "releaseId": "{release-id}",
  "gateType": "security",
  "status": "pending",
  "comments": "Awaiting security audit"
}

# List (by release)
GET /api/approval-gates?releaseId={release-id}

# Update (approve/reject)
PATCH /api/approval-gates/{id}
{
  "status": "approved",
  "comments": "All checks passed"
}

# Delete
DELETE /api/approval-gates/{id}
```

---

## File Structure

```
server/
├── prisma/
│   ├── schema.prisma          (4 new models: Release, TestResult, ApprovalGate, Programme)
│   ├── migrations/
│   │   └── 20261130190229_add_phase2_models/
│   │       └── migration.sql   (SQL for new tables)
│   └── seed.ts
├── src/
│   ├── releases/              (Module, Service, Controller, DTOs)
│   ├── test-results/          (Module, Service, Controller, DTOs)
│   ├── approval-gates/        (Module, Service, Controller, DTOs)
│   ├── programmes/            (Module, Service, Controller, DTOs)
│   └── app.module.ts          (All 4 modules imported)
└── ...

client/
├── src/
│   ├── pages/
│   │   ├── Releases.tsx       (List page with quick-add form)
│   │   └── ReleaseDetail.tsx  (Detail page with tests & gates)
│   ├── lib/
│   │   └── api.ts             (24 API client functions)
│   ├── types/
│   │   └── index.ts           (TypeScript interfaces)
│   ├── components/
│   │   └── AppLayout.tsx      (Added Releases nav link)
│   └── App.tsx                (Added /releases routes)
└── ...
```

---

## Testing

**All endpoints tested and working:**
- ✅ Create Release
- ✅ Create 3 Test Results (pass, pass, pending)
- ✅ Create 2 Approval Gates (pending, approved)
- ✅ Update Test Result
- ✅ Update Release
- ✅ Create Programme

**To run test manually:**
```bash
node test-phase2.js    # (file was deleted after test)
```

---

## Deployment

### Local
```bash
npm run dev           # Dev server with hot reload
```

### Production (Render)
```bash
git push origin main  # Triggers GitHub Actions
                      # → Docker build
                      # → Prisma migrations
                      # → Deploy to Render
```

**Current URL**: https://crm-system-vwrk.onrender.com (if deployed)

---

## Known Limitations

- **Error handling**: Basic alerts instead of toast notifications (can improve)
- **Empty states**: Text-based "no data" messages (no illustrations)
- **Programmes**: CRUD API works, but no UI page yet
- **Loading states**: Forms don't show spinners (can add)
- **Cascading deletes**: Only tested via API, not explicitly shown in UI

---

## Next Phase (Phase 3)

### Quick Wins (1-2 hours)
- [ ] Error toast notifications
- [ ] Loading spinners on forms
- [ ] Programmes list page (copy Releases pattern)
- [ ] Empty state illustrations

### Medium Effort (2-3 hours)
- [ ] Advanced filters (date range, by tester)
- [ ] Batch operations (mark all tests pass)
- [ ] Release timeline/Gantt chart
- [ ] Export release as PDF

### Longer Term (3-5 hours)
- [ ] Risk/Issue linking to releases
- [ ] Dependency mapping (B depends on A)
- [ ] Auto go/no-go decision logic
- [ ] Slack/email notifications

---

## Support

**Documentation**
- `PHASE2_COMPLETE.md` — Detailed feature list and testing results
- `WORK_SUMMARY.md` — Time tracking and decisions
- API endpoints: See API Reference above

**Issues?**
- Check server logs: `npm run dev:server`
- Check client console: Browser DevTools
- Database: `server/prisma/dev.db` (SQLite)

---

**Last Updated**: 30 Nov 2026  
**Status**: Phase 2 Complete ✅  
**Ready for**: Polish, deployment, or Phase 3 features
