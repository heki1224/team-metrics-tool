"use client";

import {
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Tooltip,
  ComposedChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Line,
} from "recharts";
import { SPACEMetrics } from "../../../src/metrics/space";

function formatHours(hours: number): string {
  if (hours === 0) return "—";
  if (hours < 1) return `${Math.round(hours * 60)}m`;
  if (hours < 24) return `${hours.toFixed(1)}h`;
  return `${(hours / 24).toFixed(1)}d`;
}

interface SPACESectionProps {
  data: SPACEMetrics;
}

export function SPACESection({ data }: SPACESectionProps) {
  const { activity, communication, efficiency, performance, radarData } = data;

  // Only show last 30 days in the chart even if period is longer
  const chartData = data.activity.timeSeries.slice(-30);

  return (
    <section>
      <h2 className="text-xl font-bold text-gray-800 mb-4">
        SPACE Framework
      </h2>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        {/* Radar Chart */}
        <div className="lg:col-span-1 bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="text-sm font-semibold text-gray-600 mb-4 uppercase tracking-wide">
            SPACE Overview
          </h3>
          <ResponsiveContainer width="100%" height={260}>
            <RadarChart data={radarData}>
              <PolarGrid />
              <PolarAngleAxis dataKey="dimension" tick={{ fontSize: 11 }} />
              <PolarRadiusAxis
                angle={90}
                domain={[0, 100]}
                tick={{ fontSize: 10 }}
              />
              <Radar
                name="Score"
                dataKey="score"
                stroke="#6366f1"
                fill="#6366f1"
                fillOpacity={0.25}
              />
              <Tooltip formatter={(v: number | undefined) => [v != null ? `${v}` : "—", "Score"]} />
            </RadarChart>
          </ResponsiveContainer>
          <p className="text-xs text-gray-400 text-center mt-1">
            S: Satisfaction (no data yet) | Scores are 0–100
          </p>
        </div>

        {/* Stat Cards */}
        <div className="lg:col-span-2 grid grid-cols-2 gap-4">
          <StatCard
            label="A — Activity"
            items={[
              { key: "Commits", value: activity.totalCommits.toString() },
              { key: "PRs Created", value: activity.totalPRsCreated.toString() },
              { key: "Contributors", value: activity.activeContributors.toString() },
              {
                key: "Commits/day",
                value: activity.commitsPerDay.toFixed(1),
              },
            ]}
            color="indigo"
          />
          <StatCard
            label="C — Communication"
            items={[
              { key: "PR Reviews", value: communication.totalPRReviews.toString() },
              { key: "Reviews/PR", value: communication.reviewsPerPR.toFixed(1) },
              { key: "Reviewers", value: communication.uniqueReviewers.toString() },
              { key: "Comments/PR", value: communication.commentsPerPR.toFixed(1) },
            ]}
            color="violet"
          />
          <StatCard
            label="E — Efficiency"
            items={[
              {
                key: "Median PR Cycle",
                value: formatHours(efficiency.medianPRCycleTimeHours),
              },
              {
                key: "Avg PR Cycle",
                value: formatHours(efficiency.avgPRCycleTimeHours),
              },
              {
                key: "Jira Cycle Time",
                value: `${efficiency.medianJiraCycleTimeDays.toFixed(1)}d`,
              },
              {
                key: "PR Merge Rate",
                value: `${(efficiency.prMergeRate * 100).toFixed(0)}%`,
              },
              ...(efficiency.avgMeetingHoursPerDay !== null
                ? [
                    {
                      key: "Meeting / Day",
                      value: `${efficiency.avgMeetingHoursPerDay.toFixed(1)}h`,
                    },
                    {
                      key: "Focus Time / Day",
                      value: `${efficiency.avgFocusHoursPerDay!.toFixed(1)}h`,
                    },
                    {
                      key: "1on1 / Period",
                      value: efficiency.oneOnOneCount!.toString(),
                    },
                    {
                      key: "After-hours Mtgs",
                      value: efficiency.afterHoursMeetings!.toString(),
                    },
                  ]
                : []),
            ]}
            color="amber"
          />
          <StatCard
            label="P — Performance"
            items={[
              {
                key: "Completed Tickets",
                value: performance.jiraCompletedTickets.toString(),
              },
              {
                key: "Completion Rate",
                value: `${(performance.jiraTicketCompletionRate * 100).toFixed(0)}%`,
              },
              {
                key: "Story Points",
                value: performance.totalStoryPointsCompleted?.toString() ?? "—",
              },
            ]}
            color="emerald"
          />
        </div>
      </div>

      {/* Activity time series */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h3 className="text-sm font-semibold text-gray-600 mb-4 uppercase tracking-wide">
          Activity Over Time (commits &amp; PRs)
        </h3>
        {chartData.length === 0 ? (
          <div className="h-[220px] flex items-center justify-center text-gray-400 text-sm">
            No data available for this period
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            <ComposedChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 11 }}
                tickFormatter={(v: string) => v.slice(5)}
                interval="preserveStartEnd"
              />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip labelFormatter={(l) => `Date: ${l}`} />
              <Bar dataKey="commits" name="Commits" fill="#6366f1" opacity={0.8} radius={[2, 2, 0, 0]} />
              <Line
                type="monotone"
                dataKey="prs"
                name="PRs"
                stroke="#f59e0b"
                strokeWidth={2}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}

interface StatCardProps {
  label: string;
  items: { key: string; value: string }[];
  color: "indigo" | "violet" | "amber" | "emerald";
}

const COLOR_MAP = {
  indigo: "border-indigo-200 bg-indigo-50",
  violet: "border-violet-200 bg-violet-50",
  amber: "border-amber-200 bg-amber-50",
  emerald: "border-emerald-200 bg-emerald-50",
};

function StatCard({ label, items, color }: StatCardProps) {
  return (
    <div className={`rounded-xl border p-4 ${COLOR_MAP[color]}`}>
      <h4 className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-3">
        {label}
      </h4>
      <dl className="space-y-1.5">
        {items.map((item) => (
          <div key={item.key} className="flex justify-between items-center">
            <dt className="text-xs text-gray-500">{item.key}</dt>
            <dd className="text-sm font-semibold text-gray-800">{item.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
