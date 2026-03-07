import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("../../../src/metrics/space", () => ({
  calcSPACE: vi.fn(),
}));

import { GET } from "../space/route";
import { calcSPACE } from "../../../src/metrics/space";

const calcSPACEMock = vi.mocked(calcSPACE);

const mockMetrics = {
  period: 30,
  activity: { totalCommits: 100, commitsPerDay: 3.3, totalPRsCreated: 10, prsPerDay: 0.3, activeContributors: 5, timeSeries: [] },
  communication: { totalPRReviews: 20, reviewsPerPR: 2, uniqueReviewers: 4, totalPRComments: 15, commentsPerPR: 1.5 },
  efficiency: { medianPRCycleTimeHours: 8, avgPRCycleTimeHours: 10, medianJiraCycleTimeDays: 3, prMergeRate: 0.9, avgMeetingHoursPerDay: null, avgFocusHoursPerDay: null, oneOnOneCount: null, afterHoursMeetings: null },
  performance: { jiraCompletedTickets: 20, jiraTicketCompletionRate: 0.8, totalStoryPointsCompleted: 50 },
  radarData: [],
};

describe("GET /api/space", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("period=30 で 200 と JSON を返す", async () => {
    calcSPACEMock.mockResolvedValue(mockMetrics as never);

    const req = new NextRequest("http://localhost:3000/api/space?period=30");
    const res = await GET(req);

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.period).toBe(30);
    expect(calcSPACEMock).toHaveBeenCalledWith(30);
  });

  it("period=500 は 365 にクランプされる", async () => {
    calcSPACEMock.mockResolvedValue({ ...mockMetrics, period: 365 } as never);

    const req = new NextRequest("http://localhost:3000/api/space?period=500");
    await GET(req);

    expect(calcSPACEMock).toHaveBeenCalledWith(365);
  });

  it("period=abc（NaN）はデフォルト 30 になる", async () => {
    calcSPACEMock.mockResolvedValue({ ...mockMetrics, period: 30 } as never);

    const req = new NextRequest("http://localhost:3000/api/space?period=abc");
    await GET(req);

    expect(calcSPACEMock).toHaveBeenCalledWith(30);
  });

  it("period 未指定はデフォルト 30 になる", async () => {
    calcSPACEMock.mockResolvedValue({ ...mockMetrics, period: 30 } as never);

    const req = new NextRequest("http://localhost:3000/api/space");
    await GET(req);

    expect(calcSPACEMock).toHaveBeenCalledWith(30);
  });

  it("calcSPACE 例外時に 500 を返す", async () => {
    calcSPACEMock.mockRejectedValue(new Error("DB error"));

    const req = new NextRequest("http://localhost:3000/api/space?period=30");
    const res = await GET(req);

    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json.error).toBeDefined();
  });
});
