-- CreateTable
CREATE TABLE "resource_vote" (
    "id" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "resource_vote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "resource_vote_resourceId_userId_key" ON "resource_vote"("resourceId", "userId");

-- CreateIndex
CREATE INDEX "resource_vote_resourceId_idx" ON "resource_vote"("resourceId");

-- AddForeignKey
ALTER TABLE "resource_vote" ADD CONSTRAINT "resource_vote_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "resource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_vote" ADD CONSTRAINT "resource_vote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
