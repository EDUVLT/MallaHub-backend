-- CreateTable
CREATE TABLE "role_change" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "actorId" TEXT,
    "previousRole" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "role_change_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "role_change_userId_idx" ON "role_change"("userId");
CREATE INDEX "role_change_actorId_idx" ON "role_change"("actorId");
CREATE INDEX "role_change_createdAt_idx" ON "role_change"("createdAt");

-- AddForeignKey
ALTER TABLE "role_change" ADD CONSTRAINT "role_change_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "role_change" ADD CONSTRAINT "role_change_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
