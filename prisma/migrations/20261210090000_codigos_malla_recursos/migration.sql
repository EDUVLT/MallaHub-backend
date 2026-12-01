ALTER TABLE "curriculum_course" ADD COLUMN "code" TEXT;
UPDATE "curriculum_course" AS cc SET "code" = c."code"
FROM "course" AS c WHERE cc."courseId" = c."id";
CREATE UNIQUE INDEX "curriculum_course_curriculumId_code_key" ON "curriculum_course"("curriculumId", "code");

ALTER TABLE "resource" ADD COLUMN "curriculumId" TEXT;
CREATE INDEX "resource_curriculumId_idx" ON "resource"("curriculumId");
ALTER TABLE "resource" ADD CONSTRAINT "resource_curriculumId_fkey"
FOREIGN KEY ("curriculumId") REFERENCES "curriculum"("id") ON DELETE SET NULL ON UPDATE CASCADE;
