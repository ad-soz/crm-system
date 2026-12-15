-- A Contact (a call, email, meeting or note) can now say which company it was about,
-- as well as the person and the deal it already records.
--
-- This only adds an empty, optional link to the contacts table, so every existing
-- Contact is kept exactly as it is. If the company is deleted its Contacts stay and
-- the link is cleared.
ALTER TABLE "contacts" ADD COLUMN "company_id" TEXT REFERENCES "companies" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "contacts_company_id_idx" ON "contacts"("company_id");

-- Fill in the company for Contacts logged before this change: the company of the
-- deal they are about, otherwise the company of the person.
UPDATE "contacts"
SET "company_id" = COALESCE(
  (SELECT "company_id" FROM "deals" WHERE "deals"."id" = "contacts"."deal_id"),
  (SELECT "company_id" FROM "people" WHERE "people"."id" = "contacts"."person_id")
)
WHERE "company_id" IS NULL;