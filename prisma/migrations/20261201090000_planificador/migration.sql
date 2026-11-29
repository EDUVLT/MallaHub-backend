-- CreateTable
CREATE TABLE "study_plan" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "curriculumId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "study_plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_plan_entry" (
    "planId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "period" TEXT,

    CONSTRAINT "study_plan_entry_pkey" PRIMARY KEY ("planId","entryId")
);

-- CreateIndex
CREATE UNIQUE INDEX "study_plan_userId_curriculumId_key" ON "study_plan"("userId", "curriculumId");

-- CreateIndex
CREATE INDEX "study_plan_entry_entryId_idx" ON "study_plan_entry"("entryId");

-- AddForeignKey
ALTER TABLE "study_plan" ADD CONSTRAINT "study_plan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_plan" ADD CONSTRAINT "study_plan_curriculumId_fkey" FOREIGN KEY ("curriculumId") REFERENCES "curriculum"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_plan_entry" ADD CONSTRAINT "study_plan_entry_planId_fkey" FOREIGN KEY ("planId") REFERENCES "study_plan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_plan_entry" ADD CONSTRAINT "study_plan_entry_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "curriculum_course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

