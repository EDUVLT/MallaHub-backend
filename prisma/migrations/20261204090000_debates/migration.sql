-- CreateTable
CREATE TABLE "discussion_thread" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "authorId" TEXT,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "removedById" TEXT,
    "removedAt" TIMESTAMP(3),
    "removalNote" TEXT,
    "lastActivityAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "discussion_thread_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "discussion_reply" (
    "id" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "authorId" TEXT,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "removedById" TEXT,
    "removedAt" TIMESTAMP(3),
    "removalNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "discussion_reply_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "discussion_thread_courseId_status_lastActivityAt_idx" ON "discussion_thread"("courseId", "status", "lastActivityAt");

-- CreateIndex
CREATE INDEX "discussion_thread_authorId_idx" ON "discussion_thread"("authorId");

-- CreateIndex
CREATE INDEX "discussion_reply_threadId_createdAt_idx" ON "discussion_reply"("threadId", "createdAt");

-- CreateIndex
CREATE INDEX "discussion_reply_authorId_idx" ON "discussion_reply"("authorId");

-- AddForeignKey
ALTER TABLE "discussion_thread" ADD CONSTRAINT "discussion_thread_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discussion_thread" ADD CONSTRAINT "discussion_thread_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discussion_reply" ADD CONSTRAINT "discussion_reply_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "discussion_thread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discussion_reply" ADD CONSTRAINT "discussion_reply_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
