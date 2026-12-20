-- CreateTable
CREATE TABLE "hierarchy_types" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "colour" TEXT NOT NULL DEFAULT 'secondary',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true
);

-- CreateTable
CREATE TABLE "hierarchy_subtypes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "colour" TEXT NOT NULL DEFAULT 'secondary',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "hierarchy_type_id" TEXT NOT NULL,
    CONSTRAINT "hierarchy_subtypes_hierarchy_type_id_fkey" FOREIGN KEY ("hierarchy_type_id") REFERENCES "hierarchy_types" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hierarchies" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "type_id" TEXT NOT NULL,
    "subtype_id" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "hierarchies_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "hierarchy_types" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hierarchies_subtype_id_fkey" FOREIGN KEY ("subtype_id") REFERENCES "hierarchy_subtypes" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hierarchy_members" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "hierarchy_id" TEXT NOT NULL,
    "parent_id" TEXT,
    "person_id" TEXT,
    "company_id" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "hierarchy_members_hierarchy_id_fkey" FOREIGN KEY ("hierarchy_id") REFERENCES "hierarchies" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "hierarchy_members_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "hierarchy_members" ("id") ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT "hierarchy_members_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "hierarchy_members_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "hierarchy_subtypes_hierarchy_type_id_idx" ON "hierarchy_subtypes"("hierarchy_type_id");

-- CreateIndex
CREATE INDEX "hierarchies_type_id_idx" ON "hierarchies"("type_id");

-- CreateIndex
CREATE INDEX "hierarchies_subtype_id_idx" ON "hierarchies"("subtype_id");

-- CreateIndex
CREATE INDEX "hierarchy_members_parent_id_idx" ON "hierarchy_members"("parent_id");

-- CreateIndex
CREATE INDEX "hierarchy_members_person_id_idx" ON "hierarchy_members"("person_id");

-- CreateIndex
CREATE INDEX "hierarchy_members_company_id_idx" ON "hierarchy_members"("company_id");

-- CreateIndex
CREATE UNIQUE INDEX "hierarchy_members_hierarchy_id_person_id_key" ON "hierarchy_members"("hierarchy_id", "person_id");

-- CreateIndex
CREATE UNIQUE INDEX "hierarchy_members_hierarchy_id_company_id_key" ON "hierarchy_members"("hierarchy_id", "company_id");

-- Starting values for the reference lists (Settings > Reference data).
INSERT INTO "hierarchy_types" ("id", "name", "colour", "sort_order", "is_active") VALUES
  ('htype-finance', 'Finance', 'info', 0, true),
  ('htype-line', 'Line', 'secondary', 1, true),
  ('htype-project', 'Project', 'warning', 2, true);

INSERT INTO "hierarchy_subtypes" ("id", "name", "colour", "sort_order", "is_active", "hierarchy_type_id") VALUES
  ('hsub-abs', 'ABS', 'warning', 0, true, 'htype-project');