import { prisma } from "../db/client";
import { validateJiraUrl } from "../lib/validateEnv";

interface JiraIssue {
  id: string;
  key: string;
  fields: {
    summary: string;
    issuetype: { name: string };
    status: { name: string };
    priority?: { name: string } | null;
    assignee?: { displayName: string } | null;
    reporter?: { displayName: string } | null;
    created: string;
    updated: string;
    resolutiondate?: string | null;
    labels: string[];
    story_points?: number | null;
    [key: string]: unknown;
  };
}

interface JiraSearchResponse {
  issues: JiraIssue[];
  nextPageToken?: string; // 新しいカーソルベースのページネーション
  isLast?: boolean;       // 最後のページかどうかのフラグ
}

async function jiraFetch<T>(path: string, retries = 3): Promise<T> {
  const baseUrl = process.env.JIRA_BASE_URL;
  const email = process.env.JIRA_EMAIL;
  const token = process.env.JIRA_API_TOKEN;

  if (!baseUrl || !email || !token) {
    throw new Error("Jira credentials not configured");
  }

  validateJiraUrl(baseUrl);

  const credentials = Buffer.from(`${email}:${token}`).toString("base64");
  const url = `${baseUrl}/rest/api/3${path}`;

  const res = await fetch(url, {
    headers: {
      Authorization: `Basic ${credentials}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
  });

  // レート制限（429）の場合は指数バックオフでリトライ
  if (res.status === 429 && retries > 0) {
    const retryAfter = res.headers.get("Retry-After");
    // Retry-After が短すぎる場合に備え、固定バックオフ（30/60/90秒）を下限として保証
    const waitMs = Math.max(
      retryAfter ? parseInt(retryAfter, 10) * 1000 : 0,
      (4 - retries) * 30000
    );
    console.warn(`[Jira] レート制限 (429)。${waitMs / 1000}秒後にリトライします... (残り${retries}回)`);
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    return jiraFetch<T>(path, retries - 1);
  }

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Jira API error ${res.status}: ${text}`);
  }

  return res.json() as Promise<T>;
}

// 1つのプロジェクトに対してチケットを収集する内部関数
async function collectTicketsForProject(projectKey: string): Promise<void> {
  const issueTypes = ["Bug", "Incident", "Story", "Task"];

  // 初回取得期間の上限（JIRA_INITIAL_FETCH_DAYS、デフォルト90日）
  const initialFetchDays = parseInt(process.env.JIRA_INITIAL_FETCH_DAYS ?? "90", 10);

  const latestTicket = await prisma.jiraTicket.findFirst({
    where: { projectKey },
    orderBy: { syncedAt: "desc" },
  });

  let baseJql = `project = "${projectKey}" AND issuetype in (${issueTypes.map((t) => `"${t}"`).join(",")})`;

  if (latestTicket) {
    // 差分同期：前回同期日時から1日のマージンを持たせて取得
    const since = new Date(latestTicket.syncedAt.getTime() - 24 * 60 * 60 * 1000);
    const formattedDate = since.toISOString().replace("T", " ").substring(0, 16);
    baseJql += ` AND updated >= "${formattedDate}"`;
  } else {
    // 初回取得：JIRA_INITIAL_FETCH_DAYS 日以内のチケットのみ取得
    const since = new Date(Date.now() - initialFetchDays * 24 * 60 * 60 * 1000);
    const formattedDate = since.toISOString().replace("T", " ").substring(0, 16);
    baseJql += ` AND updated >= "${formattedDate}"`;
    console.log(`[Jira] 初回取得: 過去${initialFetchDays}日分のチケットを取得します (project: ${projectKey})`);
  }

  const jql = `${baseJql} ORDER BY updated DESC`;
  let nextPageToken: string | undefined = undefined;
  const maxResults = 100;

  while (true) {
    const encodedJql = encodeURIComponent(jql);
    const fields = "summary,issuetype,status,priority,assignee,reporter,created,updated,resolutiondate,labels,story_points,customfield_10016";
    // nextPageToken がある場合はクエリパラメータに含める
    const pageParam: string = nextPageToken ? `&nextPageToken=${encodeURIComponent(nextPageToken)}` : "";
    const data = await jiraFetch<JiraSearchResponse>(
      `/search/jql?jql=${encodedJql}&maxResults=${maxResults}&fields=${fields}${pageParam}`
    );

    if (data.issues.length === 0) break;

    // レート制限を避けるため、ページ間に 1 秒のインターバルを設ける
    await new Promise((resolve) => setTimeout(resolve, 1000));

    for (const issue of data.issues) {
      const f = issue.fields;
      // story points は customfield_10016 (一般的な Jira カスタムフィールド) にある場合がある
      const storyPoints =
        (f.story_points as number | null) ??
        (f.customfield_10016 as number | null) ??
        null;

      await prisma.jiraTicket.upsert({
        where: { id: issue.id },
        create: {
          id: issue.id,
          key: issue.key,
          projectKey,
          summary: f.summary,
          issueType: f.issuetype.name,
          status: f.status.name,
          priority: f.priority?.name ?? null,
          assignee: f.assignee?.displayName ?? null,
          reporter: f.reporter?.displayName ?? null,
          createdAt: new Date(f.created),
          updatedAt: new Date(f.updated),
          resolvedAt: f.resolutiondate ? new Date(f.resolutiondate) : null,
          labels: JSON.stringify(f.labels ?? []),
          storyPoints,
        },
        update: {
          status: f.status.name,
          updatedAt: new Date(f.updated),
          resolvedAt: f.resolutiondate ? new Date(f.resolutiondate) : null,
          storyPoints,
          isDeleted: false,
          syncedAt: new Date(),
        },
      });
    }

    // 最後のページに達したら終了（isLast: true または nextPageToken なし）
    if (data.isLast !== false || !data.nextPageToken) break;
    nextPageToken = data.nextPageToken;
  }

  // 論理削除チェック（Jira 側で削除されたチケットを soft delete 処理）
  const activeTickets = await prisma.jiraTicket.findMany({
    where: { projectKey, isDeleted: false },
    select: { key: true },
  });

  for (let i = 0; i < activeTickets.length; i += 100) {
    const chunk = activeTickets.slice(i, i + 100);
    const keys = chunk.map((t) => t.key);
    const jqlCheck = `issueKey in (${keys.join(",")})`;
    try {
      const data = await jiraFetch<JiraSearchResponse>(
        `/search/jql?jql=${encodeURIComponent(jqlCheck)}&fields=id,key&maxResults=100`
      );
      const existingKeys = new Set(data.issues.map((issue) => issue.key));
      const deletedKeys = keys.filter((k) => !existingKeys.has(k));

      if (deletedKeys.length > 0) {
        await prisma.jiraTicket.updateMany({
          where: { key: { in: deletedKeys } },
          data: { isDeleted: true, syncedAt: new Date() },
        });
      }
    } catch (e) {
      console.warn(`[Jira] 削除チェック失敗:`, e);
    }
  }

  console.log(`[Jira] project ${projectKey} のチケット同期が完了しました`);
}

export async function collectJiraTickets(): Promise<void> {
  // カンマ区切りで複数プロジェクトキーを指定可能
  const projectKeysRaw = process.env.JIRA_PROJECT_KEY;
  if (!projectKeysRaw) {
    console.warn("[Jira] JIRA_PROJECT_KEY が設定されていません。Jira 同期をスキップします");
    return;
  }

  const projectKeys = projectKeysRaw.split(",").map((k) => k.trim()).filter(Boolean);
  console.log(`[Jira] ${projectKeys.length} プロジェクトを同期します: ${projectKeys.join(", ")}`);

  for (const projectKey of projectKeys) {
    await collectTicketsForProject(projectKey);
  }
}
