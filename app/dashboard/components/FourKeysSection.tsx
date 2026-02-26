"use client";

import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { FourKeysMetrics } from "../../../src/metrics/four-keys";
import { MetricCard } from "./MetricCard";

function formatHours(hours: number): string {
  if (hours === 0) return "—";
  if (hours < 1) return `${Math.round(hours * 60)}m`;
  if (hours < 24) return `${hours.toFixed(1)}h`;
  return `${(hours / 24).toFixed(1)}d`;
}

interface FourKeysSectionProps {
  data: FourKeysMetrics;
}

export function FourKeysSection({ data }: FourKeysSectionProps) {
  const {
    deploymentFrequency: df,
    leadTimeForChanges: lt,
    changeFailureRate: cfr,
    mttr,
    timeSeries,
  } = data;

  const deployFreqLabel =
    df.deploymentsPerDay >= 1
      ? `${df.deploymentsPerDay.toFixed(1)}/day`
      : df.deploymentsPerDay >= 1 / 7
      ? `${(df.deploymentsPerDay * 7).toFixed(1)}/week`
      : `${(df.deploymentsPerDay * 30).toFixed(1)}/month`;

  return (
    <section>
      <h2 className="text-xl font-bold text-gray-800 mb-4">
        Four Keys (DORA Metrics)
      </h2>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <MetricCard
          title="Deployment Frequency"
          value={deployFreqLabel}
          subtitle={`${df.totalDeployments} deployments total`}
          rating={df.rating}
          description="How often code is deployed to production"
        />
        <MetricCard
          title="Lead Time for Changes"
          value={formatHours(lt.medianHours)}
          subtitle={`avg ${formatHours(lt.averageHours)}`}
          rating={lt.rating}
          description="Median PR creation → merge time"
        />
        <MetricCard
          title="Change Failure Rate"
          value={cfr.percentage}
          subtitle={`${cfr.failedChanges} of ${cfr.totalChanges} PRs`}
          rating={cfr.rating}
          description="Percentage of deployments causing incidents"
        />
        <MetricCard
          title="MTTR"
          value={formatHours(mttr.medianHours)}
          subtitle={`${mttr.totalIncidents} incidents resolved`}
          rating={mttr.rating}
          description="Median time to restore service"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="text-sm font-semibold text-gray-600 mb-4 uppercase tracking-wide">
            Deployment Frequency Over Time
          </h3>
          {timeSeries.deployments.length === 0 ? (
            <EmptyChart />
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={timeSeries.deployments} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v) => v.slice(5)}
                  interval="preserveStartEnd"
                />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip labelFormatter={(l) => `Date: ${l}`} />
                <Bar dataKey="value" name="Deployments" fill="#6366f1" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="text-sm font-semibold text-gray-600 mb-4 uppercase tracking-wide">
            Lead Time Trend (hours)
          </h3>
          {timeSeries.leadTime.length === 0 ? (
            <EmptyChart />
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={timeSeries.leadTime} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v) => v.slice(5)}
                  interval="preserveStartEnd"
                />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip
                  labelFormatter={(l) => `Date: ${l}`}
                  formatter={(v: number | undefined) => [v != null ? `${v.toFixed(1)}h` : "—", "Lead Time"]}
                />
                <Line
                  type="monotone"
                  dataKey="value"
                  name="Lead Time (h)"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </section>
  );
}

function EmptyChart() {
  return (
    <div className="h-[220px] flex items-center justify-center text-gray-400 text-sm">
      No data available for this period
    </div>
  );
}
