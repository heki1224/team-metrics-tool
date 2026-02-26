import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// four-keys モジュール全体をモック（prisma への依存をカット）
vi.mock("../../../src/metrics/four-keys", () => ({
  calcFourKeys: vi.fn(),
}));

import { GET } from "../metrics/route";
import { calcFourKeys } from "../../../src/metrics/four-keys";

const calcFourKeysMock = vi.mocked(calcFourKeys);

const mockMetrics = {
  period: 30,
  deploymentFrequency: {
    deploymentsPerDay: 1,
    totalDeployments: 30,
    rating: "elite",
  },
  leadTimeForChanges: { medianHours: 12, averageHours: 14, rating: "elite" },
  changeFailureRate: {
    rate: 0.05,
    percentage: "5.0%",
    totalChanges: 20,
    failedChanges: 1,
    rating: "elite",
  },
  mttr: { medianHours: 0.5, averageHours: 0.5, totalIncidents: 2, rating: "elite" },
  timeSeries: { deployments: [], leadTime: [] },
};

describe("GET /api/metrics", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("GET /api/metrics?period=30 が 200 と JSON を返す", async () => {
    calcFourKeysMock.mockResolvedValue(mockMetrics as never);

    const req = new NextRequest("http://localhost:3000/api/metrics?period=30");
    const res = await GET(req);

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.period).toBe(30);
    expect(calcFourKeysMock).toHaveBeenCalledWith(30);
  });

  it("period=500 は 365 にクランプされる", async () => {
    calcFourKeysMock.mockResolvedValue({ ...mockMetrics, period: 365 } as never);

    const req = new NextRequest("http://localhost:3000/api/metrics?period=500");
    await GET(req);

    expect(calcFourKeysMock).toHaveBeenCalledWith(365);
  });

  it("period=abc は NaN→デフォルト 30 になる", async () => {
    calcFourKeysMock.mockResolvedValue({ ...mockMetrics, period: 30 } as never);

    const req = new NextRequest("http://localhost:3000/api/metrics?period=abc");
    await GET(req);

    // isNaN("abc") → true → デフォルト 30 が使われる
    expect(calcFourKeysMock).toHaveBeenCalledWith(30);
  });

  it("calcFourKeys 例外時に 500 を返す", async () => {
    calcFourKeysMock.mockRejectedValue(new Error("DB connection failed"));

    const req = new NextRequest("http://localhost:3000/api/metrics?period=30");
    const res = await GET(req);

    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json.error).toBeDefined();
  });
});
