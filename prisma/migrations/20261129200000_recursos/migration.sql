-- CreateTable
CREATE TABLE "resource" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "uploaderId" TEXT,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "period" TEXT,
    "language" TEXT,
    "authorName" TEXT,
    "authorship" TEXT NOT NULL,
    "license" TEXT,
    "source" TEXT,
    "instructorName" TEXT,
    "permissionEvidence" TEXT,
    "url" TEXT,
    "fileKey" TEXT,
    "fileName" TEXT,
    "fileType" TEXT,
    "fileSize" INTEGER,
    "status" TEXT NOT NULL,
    "reviewerId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "resource_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "resource_fileKey_key" ON "resource"("fileKey");

-- CreateIndex
CREATE INDEX "resource_courseId_status_createdAt_idx" ON "resource"("courseId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "resource_uploaderId_idx" ON "resource"("uploaderId");

-- CreateIndex
CREATE INDEX "resource_status_createdAt_idx" ON "resource"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "resource" ADD CONSTRAINT "resource_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource" ADD CONSTRAINT "resource_uploaderId_fkey" FOREIGN KEY ("uploaderId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

