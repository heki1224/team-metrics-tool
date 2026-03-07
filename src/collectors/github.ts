import { Octokit } from "@octokit/rest";
import { prisma } from "../db/client";
import { validateGithubConfig } from "../lib/validateEnv";

const octokit = new Octokit({ auth: process.env.GITHUB_TOKEN });

const BUG_LABELS = ["bug", "defect", "hotfix", "fix"];

function isBugFixPR(labels: Array<{ name?: string }>): boolean {
  return labels.some((l) =>
    BUG_LABELS.some((b) => l.name?.toLowerCase().includes(b))
  );
}

function getRepos(): string[] {
  const repos = process.env.GITHUB_REPOS ?? "";
  return repos
    .split(",")
    .map((r) => r.trim())
    .filter(Boolean);
}

export async function collectDeployments(repo: string): Promise<void> {
  const org = process.env.GITHUB_ORG;
  if (!org) throw new Error("GITHUB_ORG is not set");

  // 初回取得期間の上限（GITHUB_INITIAL_FETCH_DAYS、デフォルト90日）
  const parsedFetchDays = parseInt(process.env.GITHUB_INITIAL_FETCH_DAYS ?? "90", 10);
  const initialFetchDays = isNaN(parsedFetchDays) ? 90 : parsedFetchDays;
  const latestDeployment = await prisma.deployment.findFirst({
    where: { repo },
    orderBy: { syncedAt: "desc" },
  });
  const since = latestDeployment
    ? new Date(latestDeployment.syncedAt.getTime() - 24 * 60 * 60 * 1000)
    : new Date(Date.now() - initialFetchDays * 24 * 60 * 60 * 1000);

  let page = 1;
  while (true) {
    const { data } = await octokit.repos.listDeployments({
      owner: org,
      repo,
      per_page: 100,
      page,
    });
    if (data.length === 0) break;

    let stoppedEarly = false;
    for (const d of data) {
      if (new Date(d.created_at) < since) { stoppedEarly = true; break; }

      // デプロイの最新ステータスを取得
      let status = "pending";
      try {
        const { data: statuses } = await octokit.repos.listDeploymentStatuses({
          owner: org,
          repo,
          deployment_id: d.id,
          per_page: 1,
        });
        if (statuses.length > 0) status = statuses[0].state;
      } catch {
        // ignore
      }

      await prisma.deployment.upsert({
        where: { id: String(d.id) },
        create: {
          id: String(d.id),
          repo,
          environment: d.environment,
          status,
          createdAt: new Date(d.created_at),
          updatedAt: new Date(d.updated_at),
          sha: d.sha,
        },
        update: {
          status,
          updatedAt: new Date(d.updated_at),
          syncedAt: new Date(),
        },
      });
    }
    if (data.length < 100 || stoppedEarly) break;
    page++;
  }
}

export async function collectReleases(repo: string): Promise<void> {
  const org = process.env.GITHUB_ORG;
  if (!org) throw new Error("GITHUB_ORG is not set");

  // 初回取得期間の上限（GITHUB_INITIAL_FETCH_DAYS、デフォルト90日）
  const parsedFetchDays = parseInt(process.env.GITHUB_INITIAL_FETCH_DAYS ?? "90", 10);
  const initialFetchDays = isNaN(parsedFetchDays) ? 90 : parsedFetchDays;
  const latestRelease = await prisma.deployment.findFirst({
    where: { repo, id: { startsWith: "release-" } },
    orderBy: { syncedAt: "desc" },
  });
  const since = latestRelease
    ? new Date(latestRelease.syncedAt.getTime() - 24 * 60 * 60 * 1000)
    : new Date(Date.now() - initialFetchDays * 24 * 60 * 60 * 1000);

  let page = 1;
  while (true) {
    const { data } = await octokit.repos.listReleases({
      owner: org,
      repo,
      per_page: 100,
      page,
    });
    if (data.length === 0) break;

    let stoppedEarly = false;
    for (const r of data) {
      if (r.draft) continue;
      if (new Date(r.created_at) < since) { stoppedEarly = true; break; }
      const releaseId = `release-${r.id}`;
      await prisma.deployment.upsert({
        where: { id: releaseId },
        create: {
          id: releaseId,
          repo,
          environment: "production",
          status: "success",
          createdAt: new Date(r.created_at),
          updatedAt: new Date(r.published_at ?? r.created_at),
          sha: r.target_commitish,
        },
        update: {
          updatedAt: new Date(r.published_at ?? r.created_at),
          syncedAt: new Date(),
        },
      });
    }
    if (data.length < 100 || stoppedEarly) break;
    page++;
  }
}

export async function collectPullRequests(repo: string): Promise<void> {
  const org = process.env.GITHUB_ORG;
  if (!org) throw new Error("GITHUB_ORG is not set");

  // 初回取得期間の上限（GITHUB_INITIAL_FETCH_DAYS、デフォルト90日）
  const parsedFetchDays = parseInt(process.env.GITHUB_INITIAL_FETCH_DAYS ?? "90", 10);
  const initialFetchDays = isNaN(parsedFetchDays) ? 90 : parsedFetchDays;

  const latestPR = await prisma.pullRequest.findFirst({
    where: { repo },
    orderBy: { syncedAt: "desc" },
  });

  const since = latestPR
    ? new Date(latestPR.syncedAt.getTime() - 24 * 60 * 60 * 1000)
    : new Date(Date.now() - initialFetchDays * 24 * 60 * 60 * 1000);

  let cursor: string | null = null;
  let hasNextPage = true;

  while (hasNextPage) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response: any = await octokit.graphql(
      `
      query ($owner: String!, $repo: String!, $cursor: String) {
        repository(owner: $owner, name: $repo) {
          pullRequests(first: 50, after: $cursor, orderBy: {field: UPDATED_AT, direction: DESC}) {
            pageInfo {
              hasNextPage
              endCursor
            }
            nodes {
              databaseId
              number
              title
              state
              updatedAt
              author { login }
              createdAt
              mergedAt
              closedAt
              mergeCommit { oid }
              labels(first: 10) { nodes { name } }
              reviews(first: 50) {
                nodes {
                  databaseId
                  author { login }
                  state
                  submittedAt
                }
              }
            }
          }
        }
      }
      `,
      {
        owner: org,
        repo,
        cursor,
      }
    );

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const pullRequests: any = response.repository?.pullRequests;
    if (!pullRequests) break;

    hasNextPage = pullRequests.pageInfo.hasNextPage;
    cursor = pullRequests.pageInfo.endCursor;

    let stoppedEarly = false;

    for (const pr of pullRequests.nodes) {
      if (!pr.databaseId) continue;

      const prUpdatedAt = new Date(pr.updatedAt);
      if (prUpdatedAt < since) {
        stoppedEarly = true;
        break;
      }

      const labels = pr.labels?.nodes || [];
      const isBug = isBugFixPR(labels);

      const stateMapping: Record<string, string> = {
        OPEN: "open",
        CLOSED: "closed",
        MERGED: "closed",
      };

      const prRecord = await prisma.pullRequest.upsert({
        where: { id: pr.databaseId },
        create: {
          id: pr.databaseId,
          repo,
          number: pr.number,
          title: pr.title,
          state: stateMapping[pr.state] || pr.state.toLowerCase(),
          authorLogin: pr.author?.login ?? "unknown",
          createdAt: new Date(pr.createdAt),
          mergedAt: pr.mergedAt ? new Date(pr.mergedAt) : null,
          closedAt: pr.closedAt ? new Date(pr.closedAt) : null,
          mergeCommitSha: pr.mergeCommit?.oid ?? null,
          isBugFix: isBug,
        },
        update: {
          state: stateMapping[pr.state] || pr.state.toLowerCase(),
          mergedAt: pr.mergedAt ? new Date(pr.mergedAt) : null,
          closedAt: pr.closedAt ? new Date(pr.closedAt) : null,
          mergeCommitSha: pr.mergeCommit?.oid ?? null,
          isBugFix: isBug,
          syncedAt: new Date(),
        },
      });

      const reviews = pr.reviews?.nodes || [];
      for (const review of reviews) {
        if (!review.databaseId) continue;
        await prisma.pRReview.upsert({
          where: { id: review.databaseId },
          create: {
            id: review.databaseId,
            pullRequestId: prRecord.id,
            reviewerLogin: review.author?.login ?? "unknown",
            state: review.state?.toLowerCase() ?? "unknown",
            submittedAt: review.submittedAt ? new Date(review.submittedAt) : null,
          },
          update: {
            state: review.state?.toLowerCase() ?? "unknown",
            syncedAt: new Date(),
          },
        });
      }
    }

    if (stoppedEarly || !hasNextPage) {
      break;
    }
  }
}

export async function collectCommits(repo: string): Promise<void> {
  const org = process.env.GITHUB_ORG;
  if (!org) throw new Error("GITHUB_ORG is not set");

  const latestCommit = await prisma.commit.findFirst({
    where: { repo },
    orderBy: { committedAt: "desc" },
  });

  // 初回取得期間の上限（GITHUB_INITIAL_FETCH_DAYS、デフォルト90日）
  const parsedFetchDays = parseInt(process.env.GITHUB_INITIAL_FETCH_DAYS ?? "90", 10);
  const initialFetchDays = isNaN(parsedFetchDays) ? 90 : parsedFetchDays;
  const since = new Date();
  if (latestCommit) {
    // 1day overlap
    since.setTime(latestCommit.committedAt.getTime() - 24 * 60 * 60 * 1000);
  } else {
    since.setDate(since.getDate() - initialFetchDays);
  }

  let page = 1;
  while (true) {
    const { data } = await octokit.repos.listCommits({
      owner: org,
      repo,
      since: since.toISOString(),
      per_page: 100,
      page,
    });
    if (data.length === 0) break;

    for (const c of data) {
      await prisma.commit.upsert({
        where: { sha: c.sha },
        create: {
          sha: c.sha,
          repo,
          message: c.commit.message.split("\n")[0].slice(0, 500),
          authorLogin: c.author?.login ?? null,
          authorName: c.commit.author?.name ?? "unknown",
          committedAt: new Date(c.commit.author?.date ?? c.commit.committer?.date ?? new Date()),
        },
        update: {
          syncedAt: new Date(),
        },
      });
    }
    if (data.length < 100) break;
    page++;
  }
}

export async function syncAllRepos(): Promise<void> {
  validateGithubConfig();
  const repos = getRepos();
  if (repos.length === 0) {
    return;
  }

  for (const repo of repos) {
    console.log(`[GitHub] Syncing ${repo}...`);
    const collectors: Array<{ name: string; fn: (repo: string) => Promise<void> }> = [
      { name: "deployments", fn: collectDeployments },
      { name: "releases", fn: collectReleases },
      { name: "pullRequests", fn: collectPullRequests },
      { name: "commits", fn: collectCommits },
    ];
    for (const { name, fn } of collectors) {
      try {
        await fn(repo);
      } catch (err) {
        console.error(`[GitHub] Failed to collect ${name} for ${repo}:`, err);
      }
    }
    console.log(`[GitHub] ${repo} synced`);
  }
}
