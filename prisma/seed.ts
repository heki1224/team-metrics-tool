/**
 * サンプルデータ投入スクリプト
 * 実行: npx tsx prisma/seed.ts
 */
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../app/generated/prisma/client";
import path from "path";

const adapter = new PrismaBetterSqlite3({
  url: path.resolve(process.cwd(), "./dev.db"),
});
const prisma = new PrismaClient({ adapter });

function daysAgo(n: number, offsetHours = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(d.getHours() - offsetHours);
  return d;
}

async function main() {
  console.log("🌱 Seeding sample data...");

  // クリア
  await prisma.pRComment.deleteMany();
  await prisma.pRReview.deleteMany();
  await prisma.pullRequest.deleteMany();
  await prisma.deployment.deleteMany();
  await prisma.commit.deleteMany();
  await prisma.jiraTicket.deleteMany();
  await prisma.calendarEvent.deleteMany();
  await prisma.syncLog.deleteMany();

  // ── Deployments (過去30日、ほぼ毎日) ──────────────────────────────
  const deployDays = [0,1,2,3,4,6,7,8,9,10,11,13,14,15,16,17,18,20,21,22,23,24,25,27,28,29];
  for (const d of deployDays) {
    await prisma.deployment.create({
      data: {
        id: `deploy-${d}`,
        repo: "backend",
        environment: "production",
        status: "success",
        createdAt: daysAgo(d, 2),
        updatedAt: daysAgo(d, 1),
        sha: `sha${d}abc123`,
      },
    });
  }

  // ── Pull Requests ──────────────────────────────────────────────────
  const prs = [
    { id: 1001, title: "feat: add user authentication", days: 1,  leadH: 6,  bug: false, author: "alice" },
    { id: 1002, title: "fix: resolve memory leak in cache", days: 3,  leadH: 4,  bug: true,  author: "bob" },
    { id: 1003, title: "feat: implement search API", days: 4,  leadH: 18, bug: false, author: "carol" },
    { id: 1004, title: "fix: hotfix for payment bug", days: 5,  leadH: 2,  bug: true,  author: "alice" },
    { id: 1005, title: "refactor: optimize DB queries", days: 6,  leadH: 12, bug: false, author: "dave" },
    { id: 1006, title: "feat: add dashboard metrics", days: 8,  leadH: 24, bug: false, author: "carol" },
    { id: 1007, title: "fix: fix login redirect bug", days: 9,  leadH: 3,  bug: true,  author: "bob" },
    { id: 1008, title: "feat: CSV export feature", days: 11, leadH: 36, bug: false, author: "alice" },
    { id: 1009, title: "chore: upgrade dependencies", days: 13, leadH: 8,  bug: false, author: "dave" },
    { id: 1010, title: "feat: notification system", days: 15, leadH: 48, bug: false, author: "carol" },
    { id: 1011, title: "fix: null pointer in report gen", days: 16, leadH: 5,  bug: true,  author: "alice" },
    { id: 1012, title: "feat: add rate limiting", days: 18, leadH: 10, bug: false, author: "bob" },
    { id: 1013, title: "feat: webhook integration", days: 20, leadH: 30, bug: false, author: "carol" },
    { id: 1014, title: "fix: timezone handling issue", days: 22, leadH: 6,  bug: true,  author: "dave" },
    { id: 1015, title: "feat: dark mode support", days: 25, leadH: 20, bug: false, author: "alice" },
    { id: 1016, title: "chore: add unit tests for auth", days: 27, leadH: 14, bug: false, author: "bob" },
    { id: 1017, title: "feat: SSO integration", days: 29, leadH: 72, bug: false, author: "carol" },
  ];

  const prRecords: { id: number }[] = [];
  for (const pr of prs) {
    const mergedAt = daysAgo(pr.days);
    const createdAt = new Date(mergedAt.getTime() - pr.leadH * 3600 * 1000);
    const rec = await prisma.pullRequest.create({
      data: {
        id: pr.id,
        repo: "backend",
        number: pr.id - 1000,
        title: pr.title,
        state: "closed",
        authorLogin: pr.author,
        createdAt,
        mergedAt,
        closedAt: mergedAt,
        mergeCommitSha: `merge-sha-${pr.id}`,
        isBugFix: pr.bug,
      },
    });
    prRecords.push(rec);
  }

  // ── PR Reviews ─────────────────────────────────────────────────────
  const reviewers = ["eve", "frank", "grace", "henry"];
  for (const pr of prRecords) {
    const count = Math.floor(Math.random() * 3) + 1;
    for (let i = 0; i < count; i++) {
      await prisma.pRReview.create({
        data: {
          id: pr.id * 10 + i,
          pullRequestId: pr.id,
          reviewerLogin: reviewers[i % reviewers.length],
          state: "APPROVED",
          submittedAt: daysAgo(Math.floor(Math.random() * 28)),
        },
      });
    }
  }

  // ── Commits ────────────────────────────────────────────────────────
  const authors = ["alice", "bob", "carol", "dave", "eve"];
  let sha = 1000;
  for (let d = 0; d < 30; d++) {
    const count = [1,2,3,2,1,3,2,1,2,3,4,2,1,3,2,1,2,3,2,1,3,2,4,2,1,3,2,1,2,3][d];
    for (let i = 0; i < count; i++) {
      await prisma.commit.create({
        data: {
          sha: `commit-sha-${sha++}`,
          repo: "backend",
          message: `commit message ${sha}`,
          authorLogin: authors[(d + i) % authors.length],
          authorName: authors[(d + i) % authors.length],
          committedAt: daysAgo(d, i),
        },
      });
    }
  }

  // ── Jira Tickets ───────────────────────────────────────────────────
  const tickets = [
    // Bugs (resolved)
    { id: "J-001", key: "PROJ-1",  type: "Bug",      status: "Done",        resolvedDays: 2,  hours: 3,   sp: null },
    { id: "J-002", key: "PROJ-2",  type: "Bug",      status: "Done",        resolvedDays: 5,  hours: 8,   sp: null },
    { id: "J-003", key: "PROJ-3",  type: "Bug",      status: "Done",        resolvedDays: 9,  hours: 2,   sp: null },
    { id: "J-004", key: "PROJ-4",  type: "Bug",      status: "In Progress", resolvedDays: null, hours: null, sp: null },
    // Incidents (resolved)
    { id: "J-005", key: "PROJ-5",  type: "Incident", status: "Done",        resolvedDays: 3,  hours: 1.5, sp: null },
    { id: "J-006", key: "PROJ-6",  type: "Incident", status: "Done",        resolvedDays: 12, hours: 4,   sp: null },
    { id: "J-007", key: "PROJ-7",  type: "Incident", status: "Done",        resolvedDays: 20, hours: 0.5, sp: null },
    // Stories
    { id: "J-008", key: "PROJ-8",  type: "Story",    status: "Done",        resolvedDays: 4,  hours: 96,  sp: 5  },
    { id: "J-009", key: "PROJ-9",  type: "Story",    status: "Done",        resolvedDays: 8,  hours: 120, sp: 8  },
    { id: "J-010", key: "PROJ-10", type: "Story",    status: "Done",        resolvedDays: 14, hours: 72,  sp: 3  },
    { id: "J-011", key: "PROJ-11", type: "Story",    status: "Done",        resolvedDays: 19, hours: 80,  sp: 5  },
    { id: "J-012", key: "PROJ-12", type: "Story",    status: "In Progress", resolvedDays: null, hours: null, sp: 8  },
    { id: "J-013", key: "PROJ-13", type: "Story",    status: "In Progress", resolvedDays: null, hours: null, sp: 5  },
    // Tasks
    { id: "J-014", key: "PROJ-14", type: "Task",     status: "Done",        resolvedDays: 2,  hours: 48,  sp: 2  },
    { id: "J-015", key: "PROJ-15", type: "Task",     status: "Done",        resolvedDays: 10, hours: 24,  sp: 2  },
    { id: "J-016", key: "PROJ-16", type: "Task",     status: "To Do",       resolvedDays: null, hours: null, sp: 3  },
  ];

  for (const t of tickets) {
    const createdAt = daysAgo(29);
    const resolvedAt = t.resolvedDays != null && t.hours != null
      ? new Date(createdAt.getTime() + t.hours * 3600 * 1000)
      : null;
    await prisma.jiraTicket.create({
      data: {
        id: t.id,
        key: t.key,
        projectKey: "PROJ",
        summary: `[${t.type}] ${t.key} sample ticket`,
        issueType: t.type,
        status: t.status,
        createdAt,
        updatedAt: new Date(),
        resolvedAt,
        labels: "[]",
        storyPoints: t.sp,
      },
    });
  }

  // ── Calendar Events (過去30日) ─────────────────────────────────────
  function setTime(daysAgoN: number, hour: number, minute = 0): Date {
    const d = new Date();
    d.setDate(d.getDate() - daysAgoN);
    d.setHours(hour, minute, 0, 0);
    return d;
  }

  const calendarSeed: {
    id: string; summary: string; daysAgo: number;
    startH: number; endH: number; attendees: number; selfStatus: string;
  }[] = [
    { id: "c-001", summary: "Sprint Planning",      daysAgo: 1,  startH: 10, endH: 11, attendees: 6, selfStatus: "accepted" },
    { id: "c-002", summary: "1on1 with Alice",       daysAgo: 2,  startH: 14, endH: 15, attendees: 2, selfStatus: "accepted" },
    { id: "c-003", summary: "Design Review",         daysAgo: 2,  startH: 16, endH: 17, attendees: 4, selfStatus: "accepted" },
    { id: "c-004", summary: "Daily Standup",         daysAgo: 3,  startH: 9,  endH: 10, attendees: 5, selfStatus: "accepted" },
    { id: "c-005", summary: "Team Retro",            daysAgo: 4,  startH: 15, endH: 16, attendees: 7, selfStatus: "accepted" },
    { id: "c-006", summary: "1on1 with Bob",         daysAgo: 5,  startH: 11, endH: 12, attendees: 2, selfStatus: "accepted" },
    { id: "c-007", summary: "Incident Post-mortem",  daysAgo: 6,  startH: 13, endH: 14, attendees: 5, selfStatus: "accepted" },
    { id: "c-008", summary: "Daily Standup",         daysAgo: 7,  startH: 9,  endH: 10, attendees: 5, selfStatus: "accepted" },
    { id: "c-009", summary: "Architecture Review",   daysAgo: 8,  startH: 14, endH: 16, attendees: 4, selfStatus: "accepted" },
    { id: "c-010", summary: "1on1 with Carol",       daysAgo: 9,  startH: 10, endH: 11, attendees: 2, selfStatus: "accepted" },
    { id: "c-011", summary: "Weekly Sync",           daysAgo: 10, startH: 11, endH: 12, attendees: 8, selfStatus: "accepted" },
    { id: "c-012", summary: "Daily Standup",         daysAgo: 11, startH: 9,  endH: 10, attendees: 5, selfStatus: "accepted" },
    { id: "c-013", summary: "Product Demo",          daysAgo: 12, startH: 15, endH: 16, attendees: 10, selfStatus: "accepted" },
    { id: "c-014", summary: "Late Night Deploy",     daysAgo: 13, startH: 23, endH: 24, attendees: 3, selfStatus: "accepted" },
    { id: "c-015", summary: "1on1 with Dave",        daysAgo: 14, startH: 14, endH: 15, attendees: 2, selfStatus: "accepted" },
    { id: "c-016", summary: "Sprint Planning",       daysAgo: 15, startH: 10, endH: 11, attendees: 6, selfStatus: "accepted" },
    { id: "c-017", summary: "Daily Standup",         daysAgo: 16, startH: 9,  endH: 10, attendees: 5, selfStatus: "accepted" },
    { id: "c-018", summary: "Security Review",       daysAgo: 17, startH: 13, endH: 14, attendees: 4, selfStatus: "accepted" },
    { id: "c-019", summary: "1on1 with Eve",         daysAgo: 18, startH: 15, endH: 16, attendees: 2, selfStatus: "tentative" },
    { id: "c-020", summary: "All Hands Meeting",     daysAgo: 20, startH: 10, endH: 11, attendees: 20, selfStatus: "accepted" },
  ];

  for (const ev of calendarSeed) {
    const startTime = setTime(ev.daysAgo, ev.startH);
    const endTime = setTime(ev.daysAgo, ev.endH);
    await prisma.calendarEvent.create({
      data: {
        id: ev.id,
        calendarId: "primary",
        summary: ev.summary,
        startTime,
        endTime,
        isAllDay: false,
        attendeeCount: ev.attendees,
        attendeeStatus: ev.selfStatus,
      },
    });
  }

  console.log("✅ Seed complete!");
  console.log(`   Deployments    : ${deployDays.length}`);
  console.log(`   PullRequests   : ${prs.length} (${prs.filter(p => p.bug).length} bug fixes)`);
  console.log(`   Commits        : ${sha - 1000}`);
  console.log(`   JiraTickets    : ${tickets.length}`);
  console.log(`   CalendarEvents : ${calendarSeed.length}`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
