-- CreateTable
CREATE TABLE "Deployment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "repo" TEXT NOT NULL,
    "environment" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "sha" TEXT,
    "syncedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "PullRequest" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "repo" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "authorLogin" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL,
    "mergedAt" DATETIME,
    "closedAt" DATETIME,
    "mergeCommitSha" TEXT,
    "additions" INTEGER NOT NULL DEFAULT 0,
    "deletions" INTEGER NOT NULL DEFAULT 0,
    "changedFiles" INTEGER NOT NULL DEFAULT 0,
    "isBugFix" BOOLEAN NOT NULL DEFAULT false,
    "syncedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "PRReview" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "pullRequestId" INTEGER NOT NULL,
    "reviewerLogin" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "submittedAt" DATETIME,
    "syncedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PRReview_pullRequestId_fkey" FOREIGN KEY ("pullRequestId") REFERENCES "PullRequest" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PRComment" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "pullRequestId" INTEGER NOT NULL,
    "authorLogin" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL,
    "syncedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PRComment_pullRequestId_fkey" FOREIGN KEY ("pullRequestId") REFERENCES "PullRequest" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Commit" (
    "sha" TEXT NOT NULL PRIMARY KEY,
    "repo" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "authorLogin" TEXT,
    "authorName" TEXT NOT NULL,
    "committedAt" DATETIME NOT NULL,
    "additions" INTEGER NOT NULL DEFAULT 0,
    "deletions" INTEGER NOT NULL DEFAULT 0,
    "syncedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "JiraTicket" (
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
    "syncedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "SyncLog" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "source" TEXT NOT NULL,
    "repo" TEXT,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" DATETIME,
    "status" TEXT NOT NULL,
    "message" TEXT
);

-- CreateIndex
CREATE INDEX "Deployment_repo_createdAt_idx" ON "Deployment"("repo", "createdAt");

-- CreateIndex
CREATE INDEX "PullRequest_repo_createdAt_idx" ON "PullRequest"("repo", "createdAt");

-- CreateIndex
CREATE INDEX "PullRequest_repo_mergedAt_idx" ON "PullRequest"("repo", "mergedAt");

-- CreateIndex
CREATE INDEX "Commit_repo_committedAt_idx" ON "Commit"("repo", "committedAt");

-- CreateIndex
CREATE UNIQUE INDEX "JiraTicket_key_key" ON "JiraTicket"("key");

-- CreateIndex
CREATE INDEX "JiraTicket_projectKey_createdAt_idx" ON "JiraTicket"("projectKey", "createdAt");

-- CreateIndex
CREATE INDEX "JiraTicket_projectKey_resolvedAt_idx" ON "JiraTicket"("projectKey", "resolvedAt");
