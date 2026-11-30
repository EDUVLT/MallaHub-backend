-- CreateTable
CREATE TABLE "elective_proposal" (
    "id" TEXT NOT NULL,
    "curriculumId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "courseId" TEXT,
    "courseName" TEXT NOT NULL,
    "courseCode" TEXT,
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "proposerId" TEXT,
    "reviewerId" TEXT,
    "reviewNote" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "elective_proposal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "elective_proposal_status_createdAt_idx" ON "elective_proposal"("status", "createdAt");

-- CreateIndex
CREATE INDEX "elective_proposal_groupId_idx" ON "elective_proposal"("groupId");

-- CreateIndex
CREATE INDEX "elective_proposal_proposerId_idx" ON "elective_proposal"("proposerId");

-- AddForeignKey
ALTER TABLE "elective_proposal" ADD CONSTRAINT "elective_proposal_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "elective_group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "elective_proposal" ADD CONSTRAINT "elective_proposal_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "elective_proposal" ADD CONSTRAINT "elective_proposal_proposerId_fkey" FOREIGN KEY ("proposerId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

