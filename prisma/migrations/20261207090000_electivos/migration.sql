CREATE TABLE "elective_group" (
  "id" TEXT NOT NULL,
  "curriculumId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "description" TEXT,
  "position" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "elective_group_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "elective_group_curriculumId_name_key" ON "elective_group"("curriculumId", "name");
ALTER TABLE "elective_group" ADD CONSTRAINT "elective_group_curriculumId_fkey" FOREIGN KEY ("curriculumId") REFERENCES "curriculum"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "curriculum_course" ADD COLUMN "electiveGroupId" TEXT;
ALTER TABLE "curriculum_course" ADD CONSTRAINT "curriculum_course_electiveGroupId_fkey" FOREIGN KEY ("electiveGroupId") REFERENCES "elective_group"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "elective_option" (
  "id" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "courseId" TEXT NOT NULL,
  "credits" INTEGER,
  CONSTRAINT "elective_option_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "elective_option_groupId_courseId_key" ON "elective_option"("groupId", "courseId");
ALTER TABLE "elective_option" ADD CONSTRAINT "elective_option_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "elective_group"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "elective_option" ADD CONSTRAINT "elective_option_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "elective_option_prerequisite" (
  "optionId" TEXT NOT NULL,
  "entryId" TEXT NOT NULL,
  CONSTRAINT "elective_option_prerequisite_pkey" PRIMARY KEY ("optionId", "entryId")
);
ALTER TABLE "elective_option_prerequisite" ADD CONSTRAINT "elective_option_prerequisite_optionId_fkey" FOREIGN KEY ("optionId") REFERENCES "elective_option"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "elective_option_prerequisite" ADD CONSTRAINT "elective_option_prerequisite_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "curriculum_course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "concentration" (
  "id" TEXT NOT NULL,
  "curriculumId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "requiredCredits" INTEGER NOT NULL,
  CONSTRAINT "concentration_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "concentration_curriculumId_name_key" ON "concentration"("curriculumId", "name");
ALTER TABLE "concentration" ADD CONSTRAINT "concentration_curriculumId_fkey" FOREIGN KEY ("curriculumId") REFERENCES "curriculum"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "concentration_course" (
  "concentrationId" TEXT NOT NULL,
  "courseId" TEXT NOT NULL,
  CONSTRAINT "concentration_course_pkey" PRIMARY KEY ("concentrationId", "courseId")
);
ALTER TABLE "concentration_course" ADD CONSTRAINT "concentration_course_concentrationId_fkey" FOREIGN KEY ("concentrationId") REFERENCES "concentration"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "concentration_course" ADD CONSTRAINT "concentration_course_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "study_plan_entry" ADD COLUMN "chosenCourseId" TEXT;
