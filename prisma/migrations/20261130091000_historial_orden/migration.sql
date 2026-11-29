-- DropIndex
DROP INDEX "moderation_entry_createdAt_idx";

-- DropIndex
DROP INDEX "moderation_entry_targetId_createdAt_idx";

-- AlterTable
ALTER TABLE "moderation_entry" ADD COLUMN     "seq" SERIAL NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "moderation_entry_seq_key" ON "moderation_entry"("seq");

-- CreateIndex
CREATE INDEX "moderation_entry_createdAt_seq_idx" ON "moderation_entry"("createdAt", "seq");

-- CreateIndex
CREATE INDEX "moderation_entry_targetId_createdAt_seq_idx" ON "moderation_entry"("targetId", "createdAt", "seq");

