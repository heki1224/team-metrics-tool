-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_CalendarEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "calendarId" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "startTime" DATETIME NOT NULL,
    "endTime" DATETIME NOT NULL,
    "isAllDay" BOOLEAN NOT NULL DEFAULT false,
    "attendeeCount" INTEGER NOT NULL DEFAULT 0,
    "attendeeStatus" TEXT NOT NULL DEFAULT 'accepted',
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "syncedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_CalendarEvent" ("attendeeCount", "attendeeStatus", "calendarId", "endTime", "id", "isAllDay", "startTime", "summary", "syncedAt") SELECT "attendeeCount", "attendeeStatus", "calendarId", "endTime", "id", "isAllDay", "startTime", "summary", "syncedAt" FROM "CalendarEvent";
DROP TABLE "CalendarEvent";
ALTER TABLE "new_CalendarEvent" RENAME TO "CalendarEvent";
CREATE INDEX "CalendarEvent_calendarId_startTime_idx" ON "CalendarEvent"("calendarId", "startTime");
CREATE INDEX "CalendarEvent_startTime_idx" ON "CalendarEvent"("startTime");
CREATE TABLE "new_JiraTicket" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "key" TEXT NOT NULL,
    "projectKey" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "issueType" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "priority" TEXT,
    "assignee" TEXT,
    "reporter" TEXT,
    "createdAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "resolvedAt" DATETIME,
    "labels" TEXT NOT NULL DEFAULT '[]',
    "storyPoints" REAL,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "syncedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_JiraTicket" ("assignee", "createdAt", "id", "issueType", "key", "labels", "priority", "projectKey", "reporter", "resolvedAt", "status", "storyPoints", "summary", "syncedAt", "updatedAt") SELECT "assignee", "createdAt", "id", "issueType", "key", "labels", "priority", "projectKey", "reporter", "resolvedAt", "status", "storyPoints", "summary", "syncedAt", "updatedAt" FROM "JiraTicket";
DROP TABLE "JiraTicket";
ALTER TABLE "new_JiraTicket" RENAME TO "JiraTicket";
CREATE UNIQUE INDEX "JiraTicket_key_key" ON "JiraTicket"("key");
CREATE INDEX "JiraTicket_projectKey_createdAt_idx" ON "JiraTicket"("projectKey", "createdAt");
CREATE INDEX "JiraTicket_projectKey_resolvedAt_idx" ON "JiraTicket"("projectKey", "resolvedAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
