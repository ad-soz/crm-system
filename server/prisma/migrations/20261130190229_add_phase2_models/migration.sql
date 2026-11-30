-- CreateTable Programme
CREATE TABLE "programmes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "start_date" DATETIME,
    "end_date" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'planning',
    "on_time_percentage" REAL NOT NULL DEFAULT 0,
    "utilization_percent" REAL NOT NULL DEFAULT 0,
    "active_risk_count" INTEGER NOT NULL DEFAULT 0,
    "owner_id" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "programmes_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users" ("id") ON DELETE SET NULL
);

-- CreateTable Release
CREATE TABLE "releases" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "project_id" TEXT,
    "name" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "planned_date" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'planning',
    "go_no_go_decision" TEXT,
    "created_by_id" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "releases_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users" ("id") ON DELETE SET NULL
);

-- CreateTable TestResult
CREATE TABLE "test_results" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "release_id" TEXT NOT NULL,
    "test_name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "error_message" TEXT,
    "linked_issue_id" TEXT,
    "executed_by_id" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "test_results_release_id_fkey" FOREIGN KEY ("release_id") REFERENCES "releases" ("id") ON DELETE CASCADE,
    CONSTRAINT "test_results_executed_by_id_fkey" FOREIGN KEY ("executed_by_id") REFERENCES "users" ("id") ON DELETE SET NULL
);

-- CreateTable ApprovalGate
CREATE TABLE "approval_gates" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "release_id" TEXT NOT NULL,
    "gate_type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "approved_by_id" TEXT,
    "comments" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "approval_gates_release_id_fkey" FOREIGN KEY ("release_id") REFERENCES "releases" ("id") ON DELETE CASCADE,
    CONSTRAINT "approval_gates_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users" ("id") ON DELETE SET NULL
);

-- CreateIndex
CREATE INDEX "releases_project_id_idx" ON "releases"("project_id");

-- CreateIndex
CREATE INDEX "test_results_release_id_idx" ON "test_results"("release_id");

-- CreateIndex
CREATE INDEX "approval_gates_release_id_idx" ON "approval_gates"("release_id");
