# Deployment Status - Phase 2

## ✅ Deployment Triggered

**Pushed to GitHub**: 30 Nov 2026, ~19:20 UTC  
**Branch**: main  
**Commits**: 5782c77 (HEAD)

### What Happens Next

1. **GitHub Actions** runs `docker-build.yml`
   - Checks out code
   - Builds Docker image
   - Pushes to ghcr.io (GitHub Container Registry)
   - Takes ~3-5 minutes

2. **Render Webhook** detects new image
   - Triggers deployment
   - Pulls image from registry
   - Starts container with `/app/docker-entrypoint.sh`
   - Runs `npx prisma migrate deploy` (applies Phase 2 migrations)
   - Starts Node server
   - Takes ~2-3 minutes

3. **Live!**
   - Database updated with Release, TestResult, ApprovalGate, Programme tables
   - API endpoints live at `https://crm-system-vwrk.onrender.com/api/releases`
   - UI accessible at `https://crm-system-vwrk.onrender.com/releases`

**Total time**: ~5-8 minutes

---

## Check Deployment Status

### Option 1: Render Dashboard
- Go to https://dashboard.render.com/
- Find "crm-system" service
- Check "Logs" tab for build/deploy status

### Option 2: GitHub Actions
- Go to https://github.com/ad-soz/crm-system/actions
- Watch the latest run (docker-build.yml)
- Shows build progress and any errors

### Option 3: Check Live URL
- Once deployed, visit: https://crm-system-vwrk.onrender.com/login
- If live, login page loads ✅
- If building, you'll see Render's "Building" page

### Option 4: API Test
```bash
curl https://crm-system-vwrk.onrender.com/api/health
# Should return 200 OK when live
```

---

## What Was Deployed

**Code changes in this phase:**
- 4 new database models (Release, TestResult, ApprovalGate, Programme)
- 1 database migration (applies automatically on startup)
- 4 new backend services/controllers (20 API endpoints)
- 2 new React pages (Releases list, Releases detail)
- API client wrapper functions
- TypeScript types

**Files deployed:**
- `server/dist/` (compiled backend)
- `client/dist/` (compiled frontend)
- `server/prisma/migrations/` (database migrations)
- `.env` (production environment variables on Render)

---

## Verification Checklist

Once deployment completes, verify:

- [ ] API is responding: `curl https://crm-system-vwrk.onrender.com/api/releases -H "Authorization: Bearer {token}"`
- [ ] Database migrations ran: Check no errors in Render logs
- [ ] Frontend loads: Visit https://crm-system-vwrk.onrender.com/releases
- [ ] Can create release: Use UI or API
- [ ] Can log test results: Add test to release
- [ ] Can add gates: Add approval gate to release

---

## Rollback (If Needed)

If deployment fails:
1. Go to Render dashboard
2. Find crm-system service
3. Click "Settings" → "Environment"
4. Trigger manual deploy of previous commit

Or revert in GitHub and push again:
```bash
git revert HEAD
git push origin main
```

---

## Production Database

**Location**: `/app/data/crm.db` (persistent disk on Render)  
**Backup**: Manual backups stored in `/app/data/backups/`  
**Migration**: Automatic on every deploy (via docker-entrypoint.sh)

**Important**: The data persists between deployments. If you need a fresh database:
- Delete the persistent disk in Render dashboard
- Redeploy
- New database created from scratch

---

## Next Steps

1. **Wait 5-8 minutes** for deployment to complete
2. **Check Render dashboard** for status
3. **Visit live URL** to verify everything works
4. **Test on production**: Create a release, log tests, add gates
5. **Share with team** if ready

---

## Deployment Details

**Service**: crm-system (Free tier)  
**Docker Image**: ghcr.io/ad-soz/crm-system:main  
**Runtime**: Node.js 22 Alpine  
**Port**: 5173 (combined server + static client)  
**Persistent Storage**: 1 GB disk at `/app/data`  
**Health Check**: API /health endpoint every 30s  

---

**Last Updated**: 30 Nov 2026  
**Deployment Status**: 🟡 In Progress (ETA 5-8 min)  
**Check back in**: 10 minutes
