-- CreateTable
CREATE TABLE "FeedJob" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "site" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "company" TEXT,
    "location" TEXT,
    "remote" BOOLEAN NOT NULL DEFAULT false,
    "url" TEXT NOT NULL,
    "jdText" TEXT NOT NULL,
    "employmentType" TEXT,
    "payText" TEXT,
    "postedAt" DATETIME,
    "flags" TEXT NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'new',
    "jobId" INTEGER,
    "firstSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FeedJob_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FeedRun" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "site" TEXT NOT NULL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME,
    "listed" INTEGER NOT NULL DEFAULT 0,
    "inserted" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT
);

-- CreateIndex
CREATE UNIQUE INDEX "FeedJob_jobId_key" ON "FeedJob"("jobId");

-- CreateIndex
CREATE INDEX "FeedJob_status_postedAt_idx" ON "FeedJob"("status", "postedAt");

-- CreateIndex
CREATE UNIQUE INDEX "FeedJob_site_externalId_key" ON "FeedJob"("site", "externalId");

-- CreateIndex
CREATE INDEX "FeedRun_site_startedAt_idx" ON "FeedRun"("site", "startedAt");
