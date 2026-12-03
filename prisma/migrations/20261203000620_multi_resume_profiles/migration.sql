-- Multiple resume profiles.
-- Creates ResumeProfile and moves every existing Experience/Project/Skill/
-- Education row into a first profile named "Master", whose summary is copied
-- from Profile.summaryBase. Nothing is deleted.
-- CreateTable
CREATE TABLE "ResumeProfile" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "summary" TEXT NOT NULL DEFAULT '',
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "orderIndex" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- Seed the first profile from the existing master data (id 1 = default).
INSERT INTO "ResumeProfile" ("id", "name", "description", "summary", "isDefault", "orderIndex", "updatedAt")
SELECT 1, 'Master', 'Everything — the original single profile.',
       COALESCE((SELECT "summaryBase" FROM "Profile" ORDER BY "id" LIMIT 1), ''),
       true, 0, CURRENT_TIMESTAMP;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Education" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "resumeProfileId" INTEGER NOT NULL,
    "institution" TEXT NOT NULL,
    "location" TEXT,
    "degree" TEXT NOT NULL,
    "startDate" TEXT NOT NULL,
    "endDate" TEXT,
    "coursework" TEXT,
    "orderIndex" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Education_resumeProfileId_fkey" FOREIGN KEY ("resumeProfileId") REFERENCES "ResumeProfile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Education" ("coursework", "createdAt", "degree", "endDate", "id", "institution", "location", "orderIndex", "startDate", "updatedAt", "resumeProfileId") SELECT "coursework", "createdAt", "degree", "endDate", "id", "institution", "location", "orderIndex", "startDate", "updatedAt", 1 FROM "Education";
DROP TABLE "Education";
ALTER TABLE "new_Education" RENAME TO "Education";
CREATE INDEX "Education_resumeProfileId_idx" ON "Education"("resumeProfileId");
CREATE TABLE "new_Experience" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "resumeProfileId" INTEGER NOT NULL,
    "company" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "location" TEXT,
    "startDate" TEXT NOT NULL,
    "endDate" TEXT,
    "bullets" TEXT NOT NULL,
    "orderIndex" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Experience_resumeProfileId_fkey" FOREIGN KEY ("resumeProfileId") REFERENCES "ResumeProfile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Experience" ("bullets", "company", "createdAt", "endDate", "id", "location", "orderIndex", "startDate", "title", "updatedAt", "resumeProfileId") SELECT "bullets", "company", "createdAt", "endDate", "id", "location", "orderIndex", "startDate", "title", "updatedAt", 1 FROM "Experience";
DROP TABLE "Experience";
ALTER TABLE "new_Experience" RENAME TO "Experience";
CREATE INDEX "Experience_resumeProfileId_idx" ON "Experience"("resumeProfileId");
CREATE TABLE "new_Job" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "companyId" INTEGER NOT NULL,
    "externalId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "location" TEXT,
    "remote" BOOLEAN NOT NULL DEFAULT false,
    "url" TEXT NOT NULL,
    "jdText" TEXT NOT NULL,
    "archetype" TEXT,
    "score" REAL,
    "scoreReason" TEXT,
    "sponsorsH1b" TEXT,
    "status" TEXT NOT NULL DEFAULT 'new',
    "source" TEXT NOT NULL DEFAULT 'manual',
    "fetchedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "scoredAt" DATETIME,
    "tailoredAt" DATETIME,
    "appliedAt" DATETIME,
    "notes" TEXT,
    "resumeProfileId" INTEGER,
    CONSTRAINT "Job_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Job_resumeProfileId_fkey" FOREIGN KEY ("resumeProfileId") REFERENCES "ResumeProfile" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Job" ("appliedAt", "archetype", "companyId", "externalId", "fetchedAt", "id", "jdText", "location", "notes", "remote", "score", "scoreReason", "scoredAt", "source", "sponsorsH1b", "status", "tailoredAt", "title", "url") SELECT "appliedAt", "archetype", "companyId", "externalId", "fetchedAt", "id", "jdText", "location", "notes", "remote", "score", "scoreReason", "scoredAt", "source", "sponsorsH1b", "status", "tailoredAt", "title", "url" FROM "Job";
DROP TABLE "Job";
ALTER TABLE "new_Job" RENAME TO "Job";
CREATE UNIQUE INDEX "Job_companyId_externalId_key" ON "Job"("companyId", "externalId");
CREATE TABLE "new_Project" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "resumeProfileId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "context" TEXT,
    "startDate" TEXT,
    "endDate" TEXT,
    "bullets" TEXT NOT NULL,
    "tags" TEXT NOT NULL,
    "isPersonal" BOOLEAN NOT NULL DEFAULT false,
    "url" TEXT,
    "orderIndex" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Project_resumeProfileId_fkey" FOREIGN KEY ("resumeProfileId") REFERENCES "ResumeProfile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Project" ("bullets", "context", "createdAt", "endDate", "id", "isPersonal", "name", "orderIndex", "startDate", "tags", "updatedAt", "url", "resumeProfileId") SELECT "bullets", "context", "createdAt", "endDate", "id", "isPersonal", "name", "orderIndex", "startDate", "tags", "updatedAt", "url", 1 FROM "Project";
DROP TABLE "Project";
ALTER TABLE "new_Project" RENAME TO "Project";
CREATE INDEX "Project_resumeProfileId_idx" ON "Project"("resumeProfileId");
CREATE TABLE "new_Skill" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "resumeProfileId" INTEGER NOT NULL,
    "category" TEXT NOT NULL,
    "items" TEXT NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Skill_resumeProfileId_fkey" FOREIGN KEY ("resumeProfileId") REFERENCES "ResumeProfile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Skill" ("category", "createdAt", "id", "items", "priority", "updatedAt", "resumeProfileId") SELECT "category", "createdAt", "id", "items", "priority", "updatedAt", 1 FROM "Skill";
DROP TABLE "Skill";
ALTER TABLE "new_Skill" RENAME TO "Skill";
CREATE INDEX "Skill_resumeProfileId_idx" ON "Skill"("resumeProfileId");
CREATE TABLE "new_Tailoring" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "jobId" INTEGER NOT NULL,
    "texPath" TEXT NOT NULL,
    "pdfPath" TEXT,
    "jdSummary" TEXT NOT NULL,
    "summaryRewritten" TEXT NOT NULL,
    "projectIdsSelected" TEXT NOT NULL,
    "skillsReordered" TEXT NOT NULL,
    "experienceEdits" TEXT NOT NULL,
    "rationaleMd" TEXT NOT NULL,
    "keywordCoverage" REAL,
    "modelUsed" TEXT,
    "resumeProfileId" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Tailoring_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Tailoring_resumeProfileId_fkey" FOREIGN KEY ("resumeProfileId") REFERENCES "ResumeProfile" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Tailoring" ("createdAt", "experienceEdits", "id", "jdSummary", "jobId", "keywordCoverage", "modelUsed", "pdfPath", "projectIdsSelected", "rationaleMd", "skillsReordered", "summaryRewritten", "texPath") SELECT "createdAt", "experienceEdits", "id", "jdSummary", "jobId", "keywordCoverage", "modelUsed", "pdfPath", "projectIdsSelected", "rationaleMd", "skillsReordered", "summaryRewritten", "texPath" FROM "Tailoring";
DROP TABLE "Tailoring";
ALTER TABLE "new_Tailoring" RENAME TO "Tailoring";
CREATE UNIQUE INDEX "Tailoring_jobId_key" ON "Tailoring"("jobId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
