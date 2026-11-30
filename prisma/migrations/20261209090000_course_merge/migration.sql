CREATE TABLE "course_merge" (
  "id" TEXT NOT NULL,
  "sourceId" TEXT NOT NULL,
  "destinationId" TEXT NOT NULL,
  "sourceCode" TEXT,
  "sourceName" TEXT NOT NULL,
  "destinationCode" TEXT,
  "destinationName" TEXT NOT NULL,
  "actorId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "course_merge_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "course_merge_sourceId_idx" ON "course_merge"("sourceId");
CREATE INDEX "course_merge_destinationId_idx" ON "course_merge"("destinationId");
CREATE INDEX "course_merge_actorId_idx" ON "course_merge"("actorId");
ALTER TABLE "course_merge" ADD CONSTRAINT "course_merge_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
