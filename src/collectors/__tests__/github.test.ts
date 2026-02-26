/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Octokit のメソッドをモック（vi.hoisted でホイスト前に生成）
const octokitMethods = vi.hoisted(() => ({
  repos: {
    listDeployments: vi.fn(),
    listDeploymentStatuses: vi.fn(),
    listReleases: vi.fn(),
    listCommits: vi.fn(),
  },
  pulls: {
    list: vi.fn(),
    listReviews: vi.fn(),
  },
  graphql: vi.fn(),
}));

vi.mock("@octokit/rest", () => ({
  // new Octokit(...) にはコンストラクタが必要なので通常関数を使う
  Octokit: vi.fn().mockImplementation(function () {
    return octokitMethods;
  }),
}));

import { prismaMock, resetPrismaMock } from "../../test/prisma-mock";

vi.mock("../../db/client", () => ({ prisma: prismaMock }));

import {
  collectDeployments,
  collectReleases,
  collectPullRequests,
  syncAllRepos,
} from "../github";

describe("github collector", () => {
  beforeEach(() => {
    // resetAllMocks: call history + mockOnce キューも含めてリセット
    vi.resetAllMocks();
    resetPrismaMock();
    process.env.GITHUB_ORG = "test-org";
    delete process.env.GITHUB_INITIAL_FETCH_DAYS;
  });

  it("listDeployments の結果で deployment.upsert が呼ばれる", async () => {
    const now = new Date().toISOString();
    octokitMethods.repos.listDeployments
      .mockResolvedValueOnce({
        data: [
          {
            id: 1,
            environment: "production",
            sha: "abc123",
            created_at: now,
            updated_at: now,
          },
        ],
      })
      .mockResolvedValueOnce({ data: [] }); // pagination end

    octokitMethods.repos.listDeploymentStatuses.mockResolvedValueOnce({
      data: [{ state: "success" }],
    });

    prismaMock.deployment.upsert.mockResolvedValueOnce({} as any);

    await collectDeployments("test-repo");

    expect(prismaMock.deployment.upsert).toHaveBeenCalledTimes(1);
    expect(prismaMock.deployment.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "1" },
        create: expect.objectContaining({
          id: "1",
          repo: "test-repo",
          environment: "production",
          status: "success",
        }),
      })
    );
  });

  it("GITHUB_ORG 未設定なら Error をスロー", async () => {
    delete process.env.GITHUB_ORG;

    await expect(collectDeployments("test-repo")).rejects.toThrow(
      "GITHUB_ORG is not set"
    );
  });

  it("draft=true のリリースは除外される", async () => {
    const now = new Date().toISOString();
    octokitMethods.repos.listReleases
      .mockResolvedValueOnce({
        data: [
          {
            id: 1,
            draft: true,
            created_at: now,
            published_at: now,
            tag_name: "v1.0.0",
            target_commitish: "main",
          },
          {
            id: 2,
            draft: false,
            created_at: now,
            published_at: now,
            tag_name: "v1.1.0",
            target_commitish: "main",
          },
        ],
      })
      .mockResolvedValueOnce({ data: [] });

    prismaMock.deployment.upsert.mockResolvedValueOnce({} as any);

    await collectReleases("test-repo");

    // draft=true の id=1 は除外され、id=2 のみ upsert される
    expect(prismaMock.deployment.upsert).toHaveBeenCalledTimes(1);
    expect(prismaMock.deployment.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "release-2" } })
    );
  });

  it('"bug" ラベルある PR は isBugFix=true で upsert される', async () => {
    const now = new Date().toISOString();
    octokitMethods.graphql.mockResolvedValueOnce({
      repository: {
        pullRequests: {
          pageInfo: { hasNextPage: false, endCursor: null },
          nodes: [
            {
              databaseId: 1,
              number: 1,
              title: "Fix critical bug",
              state: "CLOSED",
              updatedAt: now,
              author: { login: "user1" },
              createdAt: now,
              mergedAt: now,
              closedAt: now,
              mergeCommit: { oid: "sha1" },
              labels: { nodes: [{ name: "bug" }] },
              reviews: { nodes: [] },
            },
          ],
        },
      },
    });
    prismaMock.pullRequest.upsert.mockResolvedValueOnce({ id: 1 } as any);

    await collectPullRequests("test-repo");

    expect(prismaMock.pullRequest.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ isBugFix: true }),
        update: expect.objectContaining({ isBugFix: true }),
      })
    );
  });

  describe("syncAllRepos", () => {
    beforeEach(() => {
      process.env.GITHUB_REPOS = "test-repo";
    });

    afterEach(() => {
      delete process.env.GITHUB_REPOS;
    });

    it("1つのコレクターが失敗しても他のコレクターが継続される", async () => {
      octokitMethods.repos.listDeployments.mockRejectedValueOnce(
        new Error("API error")
      );
      octokitMethods.repos.listReleases.mockResolvedValueOnce({ data: [] });
      octokitMethods.graphql.mockResolvedValueOnce({ repository: { pullRequests: { pageInfo: { hasNextPage: false }, nodes: [] } } });
      octokitMethods.repos.listCommits.mockResolvedValueOnce({ data: [] });

      await expect(syncAllRepos()).resolves.toBeUndefined();

      expect(octokitMethods.repos.listReleases).toHaveBeenCalled();
      expect(octokitMethods.graphql).toHaveBeenCalled();
      expect(octokitMethods.repos.listCommits).toHaveBeenCalled();
    });

    it("失敗したコレクター名とリポジトリ名がエラーログに含まれる", async () => {
      const consoleSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => { });

      octokitMethods.repos.listDeployments.mockRejectedValueOnce(
        new Error("API error")
      );
      octokitMethods.repos.listReleases.mockResolvedValueOnce({ data: [] });
      octokitMethods.graphql.mockResolvedValueOnce({ repository: { pullRequests: { pageInfo: { hasNextPage: false }, nodes: [] } } });
      octokitMethods.repos.listCommits.mockResolvedValueOnce({ data: [] });

      await syncAllRepos();

      expect(consoleSpy).toHaveBeenCalledWith(
        "[GitHub] Failed to collect deployments for test-repo:",
        expect.any(Error)
      );

      consoleSpy.mockRestore();
    });
  });

  it("graphql がエラーの時は例外がそのままスローされる", async () => {
    octokitMethods.graphql.mockRejectedValueOnce(
      new Error("API rate limit exceeded")
    );

    await expect(collectPullRequests("test-repo")).rejects.toThrow("API rate limit exceeded");
    expect(prismaMock.pullRequest.upsert).toHaveBeenCalledTimes(0);
  });

  it("初回取得時（DBにデータなし）は GITHUB_INITIAL_FETCH_DAYS 日分のみ PR を取得する", async () => {
    process.env.GITHUB_INITIAL_FETCH_DAYS = "30";
    prismaMock.pullRequest.findFirst.mockResolvedValue(null); // 初回

    // 30日以内の PR のみ返す（since より新しい）
    const recentDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();
    octokitMethods.graphql.mockResolvedValueOnce({
      repository: {
        pullRequests: {
          pageInfo: { hasNextPage: false, endCursor: null },
          nodes: [
            {
              databaseId: 1,
              number: 1,
              title: "Recent PR",
              state: "CLOSED",
              updatedAt: recentDate,
              author: { login: "user1" },
              createdAt: recentDate,
              mergedAt: recentDate,
              closedAt: recentDate,
              mergeCommit: { oid: "sha1" },
              labels: { nodes: [] },
              reviews: { nodes: [] },
            },
          ],
        },
      },
    });
    prismaMock.pullRequest.upsert.mockResolvedValueOnce({ id: 1 } as any);

    await collectPullRequests("test-repo");

    // 30日以内の PR は upsert される
    expect(prismaMock.pullRequest.upsert).toHaveBeenCalledTimes(1);
  });
});
