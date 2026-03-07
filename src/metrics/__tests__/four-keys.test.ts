/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";

import { prismaMock, resetPrismaMock } from "../../test/prisma-mock";

vi.mock("../../db/client", () => ({ prisma: prismaMock }));

import { calcFourKeys } from "../four-keys";

describe("calcFourKeys", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetPrismaMock();
  });

  it("デプロイが0件なら deploymentsPerDay=0、rating=low", async () => {
    prismaMock.deployment.findMany.mockResolvedValue([]);
    prismaMock.pullRequest.findMany.mockResolvedValue([]);
    prismaMock.jiraTicket.findMany.mockResolvedValue([]);

    const result = await calcFourKeys(30);

    expect(result.deploymentFrequency.deploymentsPerDay).toBe(0);
    expect(result.deploymentFrequency.totalDeployments).toBe(0);
    expect(result.deploymentFrequency.rating).toBe("low");
  });

  it("毎日デプロイがある場合 rating=elite", async () => {
    const now = new Date();
    const deployments = Array.from({ length: 30 }, (_, i) => ({
      id: `d${i}`,
      createdAt: new Date(now.getTime() - i * 24 * 60 * 60 * 1000),
      status: "success",
      repo: "test-repo",
      environment: "production",
      updatedAt: now,
      sha: `sha${i}`,
      syncedAt: now,
    }));

    prismaMock.deployment.findMany.mockResolvedValue(deployments as any);
    prismaMock.pullRequest.findMany.mockResolvedValue([]);
    prismaMock.jiraTicket.findMany.mockResolvedValue([]);

    const result = await calcFourKeys(30);

    expect(result.deploymentFrequency.deploymentsPerDay).toBe(1);
    expect(result.deploymentFrequency.rating).toBe("elite");
  });

  it("PR の createdAt から デプロイ日時で lead time を計算する", async () => {
    const now = new Date();
    const prCreatedAt = new Date(now.getTime() - 2 * 60 * 60 * 1000); // 2時間前
    const prMergedAt = new Date(now.getTime() - 1 * 60 * 60 * 1000); // 1時間前
    const deployedAt = now;

    prismaMock.deployment.findMany
      .mockResolvedValueOnce([]) // deployment frequency
      .mockResolvedValueOnce([{ createdAt: deployedAt, repo: "test-repo" }] as any) // lead time
      .mockResolvedValueOnce([]); // CFR extended range

    prismaMock.pullRequest.findMany.mockResolvedValue([
      {
        id: 1,
        createdAt: prCreatedAt,
        mergedAt: prMergedAt,
        state: "closed",
        mergeCommitSha: "sha1",
        repo: "test-repo",
      } as any,
    ]);
    prismaMock.jiraTicket.findMany.mockResolvedValue([]);

    const result = await calcFourKeys(30);

    expect(result.leadTimeForChanges.medianHours).toBeCloseTo(2, 0);
    expect(result.leadTimeForChanges.rating).toBe("elite"); // <24h = elite
  });

  it("デプロイに結びつく Incident 割合が CFR になる", async () => {
    const now = new Date();
    const periodDeployments = Array.from({ length: 10 }, (_, i) => ({
      id: `d${i}`,
      createdAt: new Date(now.getTime() - i * 60 * 1000),
    }));

    prismaMock.deployment.findMany
      .mockResolvedValueOnce(periodDeployments as any) // deployment frequency
      // mergedPRs が空なので lead time の findMany は呼ばれない
      .mockResolvedValueOnce([{ id: "d1", createdAt: now }, { id: "d2", createdAt: now }] as any); // CFR extended range

    prismaMock.pullRequest.findMany.mockResolvedValue([]);

    prismaMock.jiraTicket.findMany.mockResolvedValue([
      { id: "i1", createdAt: now },
      { id: "i2", createdAt: now },
    ] as any);

    const result = await calcFourKeys(30);

    expect(result.changeFailureRate.rate).toBeCloseTo(0.2, 5);
    expect(result.changeFailureRate.totalChanges).toBe(10);
    expect(result.changeFailureRate.failedChanges).toBe(2);
    expect(result.changeFailureRate.percentage).toBe("20.0%");
  });

  it("Jira incident の resolvedAt-createdAt が MTTR になる", async () => {
    const now = new Date();
    const createdAt = new Date(now.getTime() - 2 * 60 * 60 * 1000); // 2時間前
    const resolvedAt = now;
    // デプロイはインシデント発生の1秒前
    const deploymentCreatedAt = new Date(createdAt.getTime() - 1000);

    prismaMock.deployment.findMany
      .mockResolvedValueOnce([]) // deployment frequency
      // mergedPRs が空なので lead time の findMany は呼ばれない
      .mockResolvedValueOnce([{ id: "d1", createdAt: deploymentCreatedAt }] as any); // CFR extended range

    prismaMock.pullRequest.findMany.mockResolvedValue([]);
    prismaMock.jiraTicket.findMany.mockResolvedValue([
      {
        id: "1",
        createdAt,
        resolvedAt,
        issueType: "Incident",
      } as any,
    ]);

    const result = await calcFourKeys(30);

    expect(result.mttr.medianHours).toBeCloseTo(2, 0);
    expect(result.mttr.totalIncidents).toBe(1);
    expect(result.mttr.rating).toBe("high"); // 1h <= MTTR < 24h = high
  });

  it("period 外のデータは集計に含まれない（since が正しく渡される）", async () => {
    prismaMock.deployment.findMany.mockResolvedValue([]);
    prismaMock.pullRequest.findMany.mockResolvedValue([]);
    prismaMock.jiraTicket.findMany.mockResolvedValue([]);

    await calcFourKeys(7);

    // deployment.findMany の where.createdAt.gte が約7日前であることを確認
    const call = prismaMock.deployment.findMany.mock.calls[0];
    expect(call).toBeDefined();
    const since = (call[0]?.where?.createdAt as any)?.gte as Date;
    expect(since).toBeInstanceOf(Date);
    const daysAgo = (Date.now() - since.getTime()) / (1000 * 60 * 60 * 24);
    expect(daysAgo).toBeCloseTo(7, 0);
  });
});
