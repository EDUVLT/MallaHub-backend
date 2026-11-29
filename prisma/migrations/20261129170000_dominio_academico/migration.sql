-- CreateTable
CREATE TABLE "country" (
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    CONSTRAINT "country_pkey" PRIMARY KEY ("code")
);
-- CreateTable
CREATE TABLE "university" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shortName" TEXT,
    "countryCode" TEXT NOT NULL,
    "website" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "university_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "program" (
    "id" TEXT NOT NULL,
    "universityId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "program_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "curriculum" (
    "id" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "validFrom" INTEGER,
    "origin" TEXT NOT NULL DEFAULT 'community',
    "sourceUrl" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "curriculum_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "course" (
    "id" TEXT NOT NULL,
    "universityId" TEXT NOT NULL,
    "code" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "course_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "curriculum_course" (
    "id" TEXT NOT NULL,
    "curriculumId" TEXT NOT NULL,
    "courseId" TEXT,
    "label" TEXT,
    "kind" TEXT NOT NULL,
    "term" INTEGER NOT NULL,
    "credits" INTEGER,
    "position" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "curriculum_course_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "curriculum_prerequisite" (
    "entryId" TEXT NOT NULL,
    "requiresId" TEXT NOT NULL,
    CONSTRAINT "curriculum_prerequisite_pkey" PRIMARY KEY ("entryId","requiresId")
);
-- CreateIndex
CREATE UNIQUE INDEX "university_slug_key" ON "university"("slug");
-- CreateIndex
CREATE INDEX "university_countryCode_idx" ON "university"("countryCode");
-- CreateIndex
CREATE UNIQUE INDEX "program_universityId_slug_key" ON "program"("universityId", "slug");
-- CreateIndex
CREATE UNIQUE INDEX "curriculum_programId_slug_key" ON "curriculum"("programId", "slug");
-- CreateIndex
CREATE INDEX "course_universityId_name_idx" ON "course"("universityId", "name");
-- CreateIndex
CREATE UNIQUE INDEX "course_universityId_code_key" ON "course"("universityId", "code");
-- CreateIndex
CREATE INDEX "curriculum_course_curriculumId_term_idx" ON "curriculum_course"("curriculumId", "term");
-- CreateIndex
CREATE UNIQUE INDEX "curriculum_course_curriculumId_courseId_key" ON "curriculum_course"("curriculumId", "courseId");
-- CreateIndex
CREATE INDEX "curriculum_prerequisite_requiresId_idx" ON "curriculum_prerequisite"("requiresId");
-- AddForeignKey
ALTER TABLE "university" ADD CONSTRAINT "university_countryCode_fkey" FOREIGN KEY ("countryCode") REFERENCES "country"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "program" ADD CONSTRAINT "program_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "university"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "curriculum" ADD CONSTRAINT "curriculum_programId_fkey" FOREIGN KEY ("programId") REFERENCES "program"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "course" ADD CONSTRAINT "course_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "university"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "curriculum_course" ADD CONSTRAINT "curriculum_course_curriculumId_fkey" FOREIGN KEY ("curriculumId") REFERENCES "curriculum"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "curriculum_course" ADD CONSTRAINT "curriculum_course_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "course"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "curriculum_prerequisite" ADD CONSTRAINT "curriculum_prerequisite_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "curriculum_course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "curriculum_prerequisite" ADD CONSTRAINT "curriculum_prerequisite_requiresId_fkey" FOREIGN KEY ("requiresId") REFERENCES "curriculum_course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Países iniciales
INSERT INTO "country" ("code", "name") VALUES ('PE', 'Perú');
