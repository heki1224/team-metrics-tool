/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";

import { prismaMock, resetPrismaMock } from "../../test/prisma-mock";

vi.mock("../../db/client", () => ({ prisma: prismaMock }));

import { calcSPACE } from "../space";

function setupEmptyMocks() {
  prismaMock.commit.findMany.mockResolvedValue([]);
  prismaMock.pullRequest.findMany.mockResolvedValue([]);
  prismaMock.pRReview.findMany.mockResolvedValue([]);
  prismaMock.pRComment.findMany.mockResolvedValue([]);
  prismaMock.jiraTicket.findMany.mockResolvedValue([]);
  prismaMock.jiraTicket.count.mockResolvedValue(0);
  prismaMock.calendarEvent.findMany.mockResolvedValue([]);
}

describe("calcSPACE", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetPrismaMock();
  });

  it("コミット数・PR 数が Activity の totalCommits/totalPRsCreated に反映", async () => {
    const now = new Date();
    prismaMock.commit.findMany.mockResolvedValue([
      {
        sha: "sha1",
        authorLogin: "user1",
        committedAt: now,
        repo: "test",
        message: "msg1",
        authorName: "User 1",
        syncedAt: now,
      } as any,
      {
        sha: "sha2",
        authorLogin: "user2",
        committedAt: now,
        repo: "test",
        message: "msg2",
        authorName: "User 2",
        syncedAt: now,
      } as any,
    ]);
    prismaMock.pullRequest.findMany.mockResolvedValue([
      {
        id: 1,
        createdAt: now,
        mergedAt: null,
        state: "open",
        _count: { reviews: 0, comments: 0 } as any,
        repo: "test",
        number: 1,
        title: "PR 1",
        authorLogin: "user1",
        closedAt: null,
        mergeCommitSha: null,
        isBugFix: false,
        syncedAt: now,
      } as any,
    ]);
    prismaMock.pRReview.findMany.mockResolvedValue([]);
    prismaMock.pRComment.findMany.mockResolvedValue([]);
    prismaMock.jiraTicket.findMany.mockResolvedValue([]);
    prismaMock.jiraTicket.count.mockResolvedValue(0);
    prismaMock.calendarEvent.findMany.mockResolvedValue([]);

    const result = await calcSPACE(30);

    expect(result.activity.totalCommits).toBe(2);
    expect(result.activity.totalPRsCreated).toBe(1);
    expect(result.activity.activeContributors).toBe(2);
  });

  it("レビュー数が Communication の totalPRReviews に反映", async () => {
    const now = new Date();
    setupEmptyMocks();
    prismaMock.pRReview.findMany.mockResolvedValue([
      { reviewerLogin: "reviewer1", pullRequestId: 1 } as any,
      { reviewerLogin: "reviewer2", pullRequestId: 1 } as any,
      { reviewerLogin: "reviewer1", pullRequestId: 2 } as any,
    ]);
    prismaMock.pullRequest.findMany.mockResolvedValue([
      {
        id: 1,
        createdAt: now,
        mergedAt: now,
        state: "closed",
        _count: { reviews: 2, comments: 0 } as any,
        repo: "test",
        number: 1,
        title: "PR 1",
        authorLogin: "user1",
        closedAt: now,
        mergeCommitSha: "sha1",
        isBugFix: false,
        syncedAt: now,
      } as any,
      {
        id: 2,
        createdAt: now,
        mergedAt: now,
        state: "closed",
        _count: { reviews: 1, comments: 0 } as any,
        repo: "test",
        number: 2,
        title: "PR 2",
        authorLogin: "user2",
        closedAt: now,
        mergeCommitSha: "sha2",
        isBugFix: false,
        syncedAt: now,
      } as any,
    ]);

    const result = await calcSPACE(30);

    expect(result.communication.totalPRReviews).toBe(3);
    expect(result.communication.uniqueReviewers).toBe(2);
  });

  it("PR cycle time の中央値が Efficiency の medianPRCycleTimeHours に反映", async () => {
    const now = new Date();
    const createdAt1 = new Date(now.getTime() - 4 * 60 * 60 * 1000); // 4h
    const createdAt2 = new Date(now.getTime() - 2 * 60 * 60 * 1000); // 2h
    setupEmptyMocks();
    prismaMock.pullRequest.findMany.mockResolvedValue([
      {
        id: 1,
        createdAt: createdAt1,
        mergedAt: now,
        state: "closed",
        _count: { reviews: 0, comments: 0 } as any,
        repo: "test",
        number: 1,
        title: "PR 1",
        authorLogin: "user1",
        closedAt: now,
        mergeCommitSha: "sha1",
        isBugFix: false,
        syncedAt: now,
      } as any,
      {
        id: 2,
        createdAt: createdAt2,
        mergedAt: now,
        state: "closed",
        _count: { reviews: 0, comments: 0 } as any,
        repo: "test",
        number: 2,
        title: "PR 2",
        authorLogin: "user2",
        closedAt: now,
        mergeCommitSha: "sha2",
        isBugFix: false,
        syncedAt: now,
      } as any,
    ]);

    const result = await calcSPACE(30);

    // median of [4h, 2h] = 3h
    expect(result.efficiency.medianPRCycleTimeHours).toBeCloseTo(3, 0);
  });

  it("radarData に 5 次元すべて（S/P/A/C/E）含まれる", async () => {
    setupEmptyMocks();

    const result = await calcSPACE(30);

    expect(result.radarData).toHaveLength(5);
    const dimensions = result.radarData.map((r) => r.dimension);
    expect(dimensions).toContain("S (Satisfaction)");
    expect(dimensions).toContain("P (Performance)");
    expect(dimensions).toContain("A (Activity)");
    expect(dimensions).toContain("C (Communication)");
    expect(dimensions).toContain("E (Efficiency)");
  });

  it("データ 0 件でも 0 を返す（除算ゼロ安全）", async () => {
    setupEmptyMocks();

    const result = await calcSPACE(30);

    expect(result.activity.totalCommits).toBe(0);
    expect(result.activity.totalPRsCreated).toBe(0);
    expect(result.communication.totalPRReviews).toBe(0);
    expect(result.communication.reviewsPerPR).toBe(0);
    expect(result.efficiency.medianPRCycleTimeHours).toBe(0);
    expect(result.performance.jiraCompletedTickets).toBe(0);
    expect(result.performance.jiraTicketCompletionRate).toBe(0);
  });

  it("土日と「休暇」イベントが稼働日から除外され、フォーカス時間が正しく計算される", async () => {
    // 期間は7日間 (水曜日〜火曜日: 2024-01-03 ~ 2024-01-09)
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2024-01-10T00:00:00.000Z"));
    setupEmptyMocks();

    const vacationStart = new Date("2024-01-03T15:00:00.000Z"); // 木曜日 00:00 JST
    const vacationEnd = new Date("2024-01-04T15:00:00.000Z");   // 金曜日 00:00 JST

    const meetingStart = new Date("2024-01-08T01:00:00.000Z"); // 月曜日 (UTC 1:00 = JST 10:00) 4時間
    const meetingEnd = new Date("2024-01-08T05:00:00.000Z");

    prismaMock.calendarEvent.findMany.mockResolvedValue([
      {
        id: "vacation-1",
        summary: "夏季休業", // "休" を含むため除外される
        startTime: vacationStart,
        endTime: vacationEnd,
        isAllDay: true,
        attendeeCount: 1,
        attendeeStatus: "accepted",
        calendarId: "cal1",
      } as any,
      {
        id: "meeting-1",
        summary: "Weekly Sync",
        startTime: meetingStart,
        endTime: meetingEnd,
        isAllDay: false,
        attendeeCount: 3,
        attendeeStatus: "accepted",
        calendarId: "cal1",
      } as any,
    ]);

    // 7日間のうち、土日(2日)と休暇(1日)を除くと稼働日は4日
    // 4時間のミーティングがあり、4日で割ると1日あたり1時間
    // フォーカス時間は 8 - 1 = 7時間になる
    const result = await calcSPACE(7);

    expect(result.efficiency.avgMeetingHoursPerDay).toBe(1);
    expect(result.efficiency.avgFocusHoursPerDay).toBe(7);

    vi.useRealTimers();
  });
});
