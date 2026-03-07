/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";

import { prismaMock, resetPrismaMock } from "../../test/prisma-mock";

vi.mock("../../db/client", () => ({ prisma: prismaMock }));

// fetch をグローバルモック
const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

import { collectJiraTickets } from "../jira";

const sampleIssue = {
  id: "10001",
  key: "TEST-1",
  fields: {
    summary: "Test issue",
    issuetype: { name: "Bug" },
    status: { name: "Done" },
    priority: { name: "High" },
    assignee: { displayName: "User 1" },
    reporter: { displayName: "User 2" },
    created: "2024-01-01T00:00:00.000Z",
    updated: "2024-01-02T00:00:00.000Z",
    resolutiondate: "2024-01-02T00:00:00.000Z",
    labels: ["backend"],
    story_points: null,
    customfield_10016: 5,
  },
};

function makeOkResponse(
  issues: unknown[],
  nextPageToken?: string,
  isLast = true
) {
  return {
    ok: true,
    json: async () => ({ issues, nextPageToken, isLast }),
    text: async () => "",
  };
}

describe("jira collector", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetPrismaMock();
    process.env.JIRA_BASE_URL = "https://test.atlassian.net";
    process.env.JIRA_EMAIL = "test@example.com";
    process.env.JIRA_API_TOKEN = "test-token";
    process.env.JIRA_PROJECT_KEY = "TEST";
    delete process.env.ALLOWED_JIRA_DOMAINS;
    delete process.env.JIRA_INITIAL_FETCH_DAYS;

    prismaMock.jiraTicket.findMany.mockResolvedValue([]);
    prismaMock.jiraTicket.updateMany.mockResolvedValue({ count: 0 } as any);
  });

  it("credentials 未設定なら Error をスロー", async () => {
    delete process.env.JIRA_BASE_URL;

    await expect(collectJiraTickets()).rejects.toThrow(
      "Jira credentials not configured"
    );
  });

  it("fetch が ok=false（400）なら Error をスロー", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 400,
      text: async () => "Bad Request",
    });

    await expect(collectJiraTickets()).rejects.toThrow("Jira API error 400");
  });

  it("nextPageToken があるとき複数ページをフェッチする", async () => {
    const page1Issues = Array.from({ length: 100 }, (_, i) => ({
      ...sampleIssue,
      id: String(10000 + i),
      key: `TEST-${i}`,
    }));
    const page2Issues = Array.from({ length: 50 }, (_, i) => ({
      ...sampleIssue,
      id: String(20000 + i),
      key: `TEST-${100 + i}`,
    }));

    fetchMock
      .mockResolvedValueOnce(makeOkResponse(page1Issues, "token-page2", false)) // ページ 1: isLast=false
      .mockResolvedValueOnce(makeOkResponse(page2Issues, undefined, true));      // ページ 2: isLast=true

    prismaMock.jiraTicket.upsert.mockResolvedValue({} as any);

    await collectJiraTickets();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(prismaMock.jiraTicket.upsert).toHaveBeenCalledTimes(150);
  });

  it("JIRA_BASE_URL が非 atlassian.net なら SSRF エラー", async () => {
    process.env.JIRA_BASE_URL = "https://evil.example.com";

    await expect(collectJiraTickets()).rejects.toThrow(/atlassian\.net/);
    // fetch は呼ばれない
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("customfield_10016 から storyPoints を取得する", async () => {
    fetchMock.mockResolvedValueOnce(makeOkResponse([sampleIssue]));
    prismaMock.jiraTicket.upsert.mockResolvedValueOnce({} as any);

    await collectJiraTickets();

    expect(prismaMock.jiraTicket.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ storyPoints: 5 }),
      })
    );
  });

  it("/search/jql エンドポイントを使用する", async () => {
    fetchMock.mockResolvedValueOnce(makeOkResponse([sampleIssue]));
    prismaMock.jiraTicket.upsert.mockResolvedValueOnce({} as any);

    await collectJiraTickets();

    // 廃止された /search ではなく /search/jql が使われることを確認
    const calledUrl = fetchMock.mock.calls[0][0] as string;
    expect(calledUrl).toContain("/search/jql");
    expect(calledUrl).not.toContain("/search?jql");
  });

  it("カンマ区切りの複数プロジェクトキーをそれぞれ同期する", async () => {
    process.env.JIRA_PROJECT_KEY = "PROJ1,PROJ2";
    // PROJ1 と PROJ2 それぞれで: 検索1回 + 削除チェック用 findMany（空）
    fetchMock
      .mockResolvedValueOnce(makeOkResponse([{ ...sampleIssue, key: "PROJ1-1" }]))  // PROJ1 search
      .mockResolvedValueOnce(makeOkResponse([{ ...sampleIssue, key: "PROJ2-1" }])); // PROJ2 search
    prismaMock.jiraTicket.upsert.mockResolvedValue({} as any);

    await collectJiraTickets();

    // 2プロジェクト分のチケットが upsert される
    expect(prismaMock.jiraTicket.upsert).toHaveBeenCalledTimes(2);
  });

  it("isLast が undefined の場合（旧 API）でも nextPageToken でページネーションを継続する", async () => {
    const page1Issues = Array.from({ length: 50 }, (_, i) => ({
      ...sampleIssue,
      id: String(10000 + i),
      key: `TEST-${i}`,
    }));
    const page2Issues = [{ ...sampleIssue, id: "20001", key: "TEST-100" }];

    // isLast が undefined（古い Jira API）でも nextPageToken がある限り継続
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ issues: page1Issues, nextPageToken: "cursor-next", isLast: undefined }),
        text: async () => "",
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ issues: page2Issues, nextPageToken: undefined, isLast: undefined }),
        text: async () => "",
      });

    prismaMock.jiraTicket.upsert.mockResolvedValue({} as any);

    await collectJiraTickets();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(prismaMock.jiraTicket.upsert).toHaveBeenCalledTimes(51);
  });

  it("初回取得時（DBにデータなし）は JIRA_INITIAL_FETCH_DAYS 日分のみ取得する", async () => {
    process.env.JIRA_INITIAL_FETCH_DAYS = "30";
    prismaMock.jiraTicket.findFirst.mockResolvedValue(null); // 初回
    fetchMock.mockResolvedValueOnce(makeOkResponse([]));

    await collectJiraTickets();

    // JQL に 30日以内のフィルターが含まれることを確認
    const calledUrl = fetchMock.mock.calls[0][0] as string;
    const jql = decodeURIComponent(calledUrl.split("jql=")[1].split("&")[0]);
    expect(jql).toContain("updated >=");
  });
});
