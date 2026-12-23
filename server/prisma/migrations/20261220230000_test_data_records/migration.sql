-- CreateTable
CREATE TABLE "test_data_records" (
    "entity" TEXT NOT NULL,
    "record_id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("entity", "record_id")
);

-- CreateIndex
CREATE INDEX "test_data_records_batch_id_idx" ON "test_data_records"("batch_id");