import { prisma } from "../db/client";

export interface FourKeysMetrics {
  period: number; // days
  deploymentFrequency: DeploymentFrequency;
  leadTimeForChanges: LeadTimeForChanges;
  changeFailureRate: ChangeFailureRate;
  mttr: MTTR;
  timeSeries: {
    deployments: TimeSeriesPoint[];
    leadTime: TimeSeriesPoint[];
  };
}

export interface DeploymentFrequency {
  deploymentsPerDay: number;
  totalDeployments: number;
  rating: DORALevel;
}

export interface LeadTimeForChanges {
  medianHours: number;
  averageHours: number;
  rating: DORALevel;
}

export interface ChangeFailureRate {
  rate: number; // 0-1
  percentage: string;
  totalChanges: number;
  failedChanges: number;
  rating: DORALevel;
}

export interface MTTR {
  medianHours: number;
  averageHours: number;
  totalIncidents: number;
  rating: DORALevel;
}

export interface TimeSeriesPoint {
  date: string;
  value: number;
}

export type DORALevel = "elite" | "high" | "medium" | "low";

function getDeploymentFrequencyRating(perDay: number): DORALevel {
  if (perDay >= 1) return "elite";      // Multiple per day or daily
  if (perDay >= 1 / 7) return "high";   // Weekly
  if (perDay >= 1 / 30) return "medium"; // Monthly
  return "low";
}

function getLeadTimeRating(hours: number): DORALevel {
  if (hours < 24) return "elite";
  if (hours < 24 * 7) return "high";
  if (hours < 24 * 30) return "medium";
  return "low";
}

function getChangeFailureRateRating(rate: number): DORALevel {
  if (rate <= 0.05) return "elite";
  if (rate <= 0.1) return "high";
  if (rate <= 0.15) return "medium";
  return "low";
}

function getMTTRRating(hours: number): DORALevel {
  if (hours < 1) return "elite";
  if (hours < 24) return "high";
  if (hours < 24 * 7) return "medium";
  return "low";
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function average(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export async function calcFourKeys(periodDays: number): Promise<FourKeysMetrics> {
  const since = new Date();
  since.setDate(since.getDate() - periodDays);

  // --- Deployment Frequency ---
  const deployments = await prisma.deployment.findMany({
    where: {
      createdAt: { gte: since },
      status: { in: ["success", "active"] },
    },
    orderBy: { createdAt: "asc" },
  });

  const totalDeployments = deployments.length;
  const deploymentsPerDay = totalDeployments / periodDays;

  // Daily deployment time series
  const deploymentsByDay = groupByDay(
    deployments.map((d: { createdAt: Date }) => ({ date: d.createdAt, value: 1 }))
  );

  // --- Lead Time for Changes ---
  // Find PRs merged in the period
  const mergedPRs = await prisma.pullRequest.findMany({
    where: {
      mergedAt: { gte: since },
      state: "closed",
      mergeCommitSha: { not: null },
    },
  });

  const leadTimes: number[] = [];
  const deployedPRs: Array<{ createdAt: Date; deployedAt: Date }> = [];

  if (mergedPRs.length > 0) {
    // N+1 解消: マージ済み PR の最古 mergedAt 以降のデプロイを一括取得
    const earliestMerged = mergedPRs.reduce<Date>(
      (min, pr) => (pr.mergedAt! < min ? pr.mergedAt! : min),
      mergedPRs[0].mergedAt!
    );
    const leadTimeDeployments = await prisma.deployment.findMany({
      where: { status: "success", createdAt: { gte: earliestMerged } },
      orderBy: { createdAt: "asc" },
    });

    // リポジトリ別にグループ化して O(1) で検索
    const deploymentsByRepo = new Map<string, typeof leadTimeDeployments>();
    for (const d of leadTimeDeployments) {
      if (!deploymentsByRepo.has(d.repo)) deploymentsByRepo.set(d.repo, []);
      deploymentsByRepo.get(d.repo)!.push(d);
    }

    for (const pr of mergedPRs) {
      if (!pr.mergedAt) continue;
      const repoDeployments = deploymentsByRepo.get(pr.repo) ?? [];
      const deployment = repoDeployments.find((d) => d.createdAt >= pr.mergedAt!);
      if (!deployment) continue;

      // Time from PR creation (approximation of first commit) to deployment
      const hours =
        (deployment.createdAt.getTime() - pr.createdAt.getTime()) / (1000 * 60 * 60);
      if (hours > 0) {
        leadTimes.push(hours);
        deployedPRs.push({ createdAt: pr.createdAt, deployedAt: deployment.createdAt });
      }
    }
  }

  const medianLeadHours = median(leadTimes);
  const avgLeadHours = average(leadTimes);

  // Weekly lead time trend (rolling average)
  const leadTimeByDay = computeLeadTimeTimeSeries(deployedPRs);

  // --- Change Failure Rate (CFR) & MTTR ---
  // Calculate incidents tied to a deployment within 48 hours
  const incidents = await prisma.jiraTicket.findMany({
    where: {
      createdAt: { gte: since },
      issueType: { in: ["Bug", "Incident"] },
    },
  });

  const failedDeploymentIds = new Set<string>();
  const mttrValues: number[] = [];
  let totalDeploymentRelatedIncidents = 0;

  // N+1 解消: インシデント期間をカバーする拡張範囲で一括取得（since - 48h）
  const extendedSince = new Date(since.getTime() - 48 * 60 * 60 * 1000);
  const allSuccessDeployments = await prisma.deployment.findMany({
    where: { status: "success", createdAt: { gte: extendedSince } },
  });

  for (const incident of incidents) {
    const fortyEightHoursBefore = new Date(
      incident.createdAt.getTime() - 48 * 60 * 60 * 1000
    );

    // メモリ内で 48h フィルタを適用
    const relatedDeployments = allSuccessDeployments.filter(
      (d) => d.createdAt >= fortyEightHoursBefore && d.createdAt <= incident.createdAt
    );

    if (relatedDeployments.length > 0) {
      for (const d of relatedDeployments) {
        failedDeploymentIds.add(d.id);
      }

      totalDeploymentRelatedIncidents++;

      // Calculate MTTR for deployment-related incidents
      if (incident.resolvedAt) {
        const hours =
          (incident.resolvedAt.getTime() - incident.createdAt.getTime()) / (1000 * 60 * 60);
        if (hours > 0) mttrValues.push(hours);
      }
    }
  }

  const failedDeploymentsCount = failedDeploymentIds.size;
  const cfr = totalDeployments > 0 ? failedDeploymentsCount / totalDeployments : 0;

  return {
    period: periodDays,
    deploymentFrequency: {
      deploymentsPerDay,
      totalDeployments,
      rating: getDeploymentFrequencyRating(deploymentsPerDay),
    },
    leadTimeForChanges: {
      medianHours: medianLeadHours,
      averageHours: avgLeadHours,
      rating: getLeadTimeRating(medianLeadHours),
    },
    changeFailureRate: {
      rate: cfr,
      percentage: `${(cfr * 100).toFixed(1)}%`,
      totalChanges: totalDeployments,
      failedChanges: failedDeploymentsCount,
      rating: getChangeFailureRateRating(cfr),
    },
    mttr: {
      medianHours: median(mttrValues),
      averageHours: average(mttrValues),
      totalIncidents: totalDeploymentRelatedIncidents,
      rating: getMTTRRating(median(mttrValues)),
    },
    timeSeries: {
      deployments: deploymentsByDay,
      leadTime: leadTimeByDay,
    },
  };
}

function groupByDay(points: { date: Date; value: number }[]): TimeSeriesPoint[] {
  const map = new Map<string, number>();
  for (const p of points) {
    const key = p.date.toISOString().slice(0, 10);
    map.set(key, (map.get(key) ?? 0) + p.value);
  }
  return Array.from(map.entries())
    .map(([date, value]) => ({ date, value }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function computeLeadTimeTimeSeries(
  prs: Array<{ createdAt: Date; deployedAt: Date }>
): TimeSeriesPoint[] {
  const byDay = new Map<string, number[]>();
  for (const pr of prs) {
    const key = pr.deployedAt.toISOString().slice(0, 10);
    const hours =
      (pr.deployedAt.getTime() - pr.createdAt.getTime()) / (1000 * 60 * 60);
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key)!.push(hours);
  }
  return Array.from(byDay.entries())
    .map(([date, values]) => ({ date, value: average(values) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}
