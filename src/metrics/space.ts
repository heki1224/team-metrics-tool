import { prisma } from "../db/client";

export interface SPACEMetrics {
  period: number;
  activity: ActivityMetrics;
  communication: CommunicationMetrics;
  efficiency: EfficiencyMetrics;
  performance: PerformanceMetrics;
  radarData: RadarPoint[];
}

export interface ActivityMetrics {
  totalCommits: number;
  commitsPerDay: number;
  totalPRsCreated: number;
  prsPerDay: number;
  activeContributors: number;
  timeSeries: { date: string; commits: number; prs: number }[];
}

export interface CommunicationMetrics {
  totalPRReviews: number;
  reviewsPerPR: number;
  uniqueReviewers: number;
  totalPRComments: number;
  commentsPerPR: number;
}

export interface EfficiencyMetrics {
  medianPRCycleTimeHours: number;
  avgPRCycleTimeHours: number;
  medianJiraCycleTimeDays: number;
  prMergeRate: number; // ratio of merged to total closed
  avgMeetingHoursPerDay: number | null;
  avgFocusHoursPerDay: number | null;
  oneOnOneCount: number | null;
  afterHoursMeetings: number | null;
}

export interface PerformanceMetrics {
  jiraCompletedTickets: number;
  jiraTicketCompletionRate: number;
  totalStoryPointsCompleted: number | null;
}

export interface RadarPoint {
  dimension: string;
  score: number; // 0-100
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function normalize(value: number, min: number, max: number): number {
  if (max <= min) return 50;
  const clamped = Math.max(min, Math.min(max, value));
  return Math.round(((clamped - min) / (max - min)) * 100);
}

export async function calcSPACE(periodDays: number): Promise<SPACEMetrics> {
  const since = new Date();
  since.setDate(since.getDate() - periodDays);

  // --- Activity (A) ---
  const commits = await prisma.commit.findMany({
    where: { committedAt: { gte: since } },
    select: { sha: true, authorLogin: true, committedAt: true },
  });
  const prsCreated = await prisma.pullRequest.findMany({
    where: { createdAt: { gte: since } },
    select: {
      id: true,
      createdAt: true,
      mergedAt: true,
      state: true,
      _count: { select: { reviews: true, comments: true } },
    },
  });

  const contributors = new Set([
    ...commits.map((c: { authorLogin: string | null }) => c.authorLogin).filter(Boolean),
  ]);

  const commitsByDay = groupByDay(commits.map((c: { committedAt: Date }) => ({ date: c.committedAt })));
  const prsByDay = groupByDay(prsCreated.map((p: { createdAt: Date }) => ({ date: p.createdAt })));
  const allDays = mergeDays(commitsByDay, prsByDay, periodDays, since);

  // --- Communication (C) ---
  const reviews = await prisma.pRReview.findMany({
    where: { submittedAt: { gte: since } },
    select: { reviewerLogin: true, pullRequestId: true },
  });
  const comments = await prisma.pRComment.findMany({
    where: { createdAt: { gte: since } },
    select: { id: true },
  });
  const uniqueReviewers = new Set(reviews.map((r: { reviewerLogin: string }) => r.reviewerLogin));
  const reviewsPerPR =
    prsCreated.length > 0 ? reviews.length / prsCreated.length : 0;
  const commentsPerPR =
    prsCreated.length > 0 ? comments.length / prsCreated.length : 0;

  type PRRecord = { id: number; createdAt: Date; mergedAt: Date | null; state: string };
  // --- Efficiency (E) ---
  const mergedPRs = prsCreated.filter((p: PRRecord) => p.mergedAt);
  const prCycleTimes = mergedPRs.map((p: PRRecord) => {
    const hours =
      (p.mergedAt!.getTime() - p.createdAt.getTime()) / (1000 * 60 * 60);
    return hours;
  });
  const closedPRs = prsCreated.filter(
    (p: PRRecord) => p.state === "closed" || p.mergedAt
  );
  const prMergeRate =
    closedPRs.length > 0 ? mergedPRs.length / closedPRs.length : 0;

  // Jira cycle time
  const resolvedTickets = await prisma.jiraTicket.findMany({
    where: { resolvedAt: { gte: since, not: null } },
    select: { createdAt: true, resolvedAt: true, storyPoints: true },
  });
  type TicketRecord = { createdAt: Date; resolvedAt: Date | null; storyPoints: number | null };
  const jiraCycleTimes = resolvedTickets
    .filter((t: TicketRecord) => t.resolvedAt)
    .map(
      (t: TicketRecord) =>
        (t.resolvedAt!.getTime() - t.createdAt.getTime()) /
        (1000 * 60 * 60 * 24)
    );
  const totalStoryPoints = resolvedTickets.reduce(
    (sum: number, t: TicketRecord) => (t.storyPoints ? sum + t.storyPoints : sum),
    0
  );

  // --- Calendar Efficiency (E) ---
  const allEvents = await prisma.calendarEvent.findMany({
    where: {
      startTime: { gte: since },
      attendeeStatus: "accepted",
    },
    select: {
      summary: true,
      startTime: true,
      endTime: true,
      isAllDay: true,
      attendeeCount: true,
    },
  });

  const timezone = process.env.CALENDAR_TIMEZONE ?? "Asia/Tokyo";

  // 休暇（終日イベント）の日付(YYYY-MM-DD)を事前にSetへ格納
  const holidayDates = new Set<string>();
  const dateFormatter = new Intl.DateTimeFormat("sv-SE", { timeZone: timezone });

  for (const ev of allEvents) {
    if (ev.isAllDay && /休|vacation|leave|holiday/i.test(ev.summary)) {
      const evStartStr = dateFormatter.format(ev.startTime);
      const evEndRaw = new Date(ev.endTime.getTime() - 1000);
      const evEndStr = dateFormatter.format(evEndRaw);

      const cursor = new Date(evStartStr + "T00:00:00Z");
      const endLimit = new Date(evEndStr + "T00:00:00Z");
      while (cursor <= endLimit) {
        // Here we just extract the YYYY-MM-DD portion safely
        const dateStr = cursor.toISOString().split("T")[0];
        holidayDates.add(dateStr);
        cursor.setDate(cursor.getDate() + 1);
      }
    }
  }

  // 稼働日（Work Days）の計算
  let workDays = 0;
  for (let i = 0; i < periodDays; i++) {
    const d = new Date(since.getTime() + i * 24 * 60 * 60 * 1000);
    const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: timezone }).format(d);

    // 土日は稼働日から除外
    if (weekday === "Sat" || weekday === "Sun") continue;

    const formattedDate = dateFormatter.format(d); // YYYY-MM-DD
    if (holidayDates.has(formattedDate)) {
      continue;
    }

    workDays++;
  }

  // フォールバック
  if (workDays === 0) workDays = 1;

  const meetingEvents = allEvents.filter(e => !e.isAllDay);

  type CalEventRecord = { startTime: Date; endTime: Date; attendeeCount: number };
  let avgMeetingHoursPerDay: number | null = null;
  let avgFocusHoursPerDay: number | null = null;
  let oneOnOneCount: number | null = null;
  let afterHoursMeetings: number | null = null;

  if (meetingEvents.length > 0) {
    let totalMeetingMs = 0;
    let oneOnOneCountVal = 0;
    let afterHoursCountVal = 0;

    for (const ev of meetingEvents as CalEventRecord[]) {
      const durationMs = ev.endTime.getTime() - ev.startTime.getTime();
      totalMeetingMs += durationMs;

      if (ev.attendeeCount === 2) oneOnOneCountVal++;

      // Detect after-hours (weekends or late night 22:00–06:00 JST)
      const startHour = parseInt(
        new Intl.DateTimeFormat("en-US", {
          hour: "numeric",
          hour12: false,
          timeZone: timezone,
        }).format(ev.startTime),
        10
      );
      const weekday = new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        timeZone: timezone,
      }).format(ev.startTime);
      const isWeekend = weekday === "Sat" || weekday === "Sun";
      const isLateNight = startHour >= 22 || startHour < 6;
      if (isWeekend || isLateNight) afterHoursCountVal++;
    }

    const totalMeetingHours = totalMeetingMs / (1000 * 60 * 60);
    const meetingHoursPerDay = totalMeetingHours / workDays;
    avgMeetingHoursPerDay = meetingHoursPerDay;
    // フォーカス時間は1時間休憩を抜いた8時間が基準
    avgFocusHoursPerDay = Math.max(0, 8 - meetingHoursPerDay);
    oneOnOneCount = oneOnOneCountVal;
    afterHoursMeetings = afterHoursCountVal;
  }

  // --- Performance (P) ---
  const totalJiraTickets = await prisma.jiraTicket.count({
    where: { createdAt: { gte: since } },
  });
  const completedJiraTickets = await prisma.jiraTicket.count({
    where: {
      createdAt: { gte: since },
      status: { in: ["Done", "Closed", "Resolved"] },
    },
  });
  const jiraCompletionRate =
    totalJiraTickets > 0 ? completedJiraTickets / totalJiraTickets : 0;

  // --- Radar scores (normalized 0-100) ---
  const activityScore = Math.min(
    100,
    Math.round(
      (commits.length / periodDays) * 10 + (prsCreated.length / periodDays) * 20
    )
  );
  const communicationScore = Math.min(
    100,
    Math.round(reviewsPerPR * 25 + commentsPerPR * 10)
  );
  const prCycleScore = normalize(
    median(prCycleTimes),
    1,
    24 * 14 // 1 hour → 2 weeks
  );
  // Lower cycle time = better: invert
  const prCycleScoreInverted = 100 - prCycleScore;

  // Blend with focus time ratio when calendar data is available
  let efficiencyScoreInverted: number;
  if (avgFocusHoursPerDay !== null) {
    // focusRatio: 8h workday assumption, clamped 0–1
    const focusRatio = Math.min(1, avgFocusHoursPerDay / 8);
    const focusScore = Math.round(focusRatio * 100);
    efficiencyScoreInverted = Math.round(
      prCycleScoreInverted * 0.6 + focusScore * 0.4
    );
  } else {
    efficiencyScoreInverted = prCycleScoreInverted;
  }
  const performanceScore = Math.round(jiraCompletionRate * 100);
  // S (Satisfaction) — placeholder
  const satisfactionScore = 0;

  return {
    period: periodDays,
    activity: {
      totalCommits: commits.length,
      commitsPerDay: commits.length / periodDays,
      totalPRsCreated: prsCreated.length,
      prsPerDay: prsCreated.length / periodDays,
      activeContributors: contributors.size,
      timeSeries: allDays,
    },
    communication: {
      totalPRReviews: reviews.length,
      reviewsPerPR,
      uniqueReviewers: uniqueReviewers.size,
      totalPRComments: comments.length,
      commentsPerPR,
    },
    efficiency: {
      medianPRCycleTimeHours: median(prCycleTimes),
      avgPRCycleTimeHours:
        prCycleTimes.length > 0
          ? prCycleTimes.reduce((a: number, b: number) => a + b, 0) / prCycleTimes.length
          : 0,
      medianJiraCycleTimeDays: median(jiraCycleTimes),
      prMergeRate,
      avgMeetingHoursPerDay,
      avgFocusHoursPerDay,
      oneOnOneCount,
      afterHoursMeetings,
    },
    performance: {
      jiraCompletedTickets: completedJiraTickets,
      jiraTicketCompletionRate: jiraCompletionRate,
      totalStoryPointsCompleted: totalStoryPoints > 0 ? totalStoryPoints : null,
    },
    radarData: [
      { dimension: "S (Satisfaction)", score: satisfactionScore },
      { dimension: "P (Performance)", score: performanceScore },
      { dimension: "A (Activity)", score: activityScore },
      { dimension: "C (Communication)", score: communicationScore },
      { dimension: "E (Efficiency)", score: efficiencyScoreInverted },
    ],
  };
}

function groupByDay(points: { date: Date }[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const p of points) {
    const key = p.date.toISOString().slice(0, 10);
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return map;
}

function mergeDays(
  commits: Map<string, number>,
  prs: Map<string, number>,
  periodDays: number,
  since: Date
): { date: string; commits: number; prs: number }[] {
  const result: { date: string; commits: number; prs: number }[] = [];
  for (let i = 0; i < periodDays; i++) {
    const d = new Date(since);
    d.setDate(d.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    result.push({
      date: key,
      commits: commits.get(key) ?? 0,
      prs: prs.get(key) ?? 0,
    });
  }
  return result;
}
