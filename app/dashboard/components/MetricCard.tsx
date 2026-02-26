"use client";

import { DORALevel } from "../../../src/metrics/four-keys";

const LEVEL_COLORS: Record<DORALevel, string> = {
  elite: "bg-emerald-50 border-emerald-200 text-emerald-800",
  high: "bg-blue-50 border-blue-200 text-blue-800",
  medium: "bg-yellow-50 border-yellow-200 text-yellow-800",
  low: "bg-red-50 border-red-200 text-red-800",
};

const BADGE_COLORS: Record<DORALevel, string> = {
  elite: "bg-emerald-100 text-emerald-700",
  high: "bg-blue-100 text-blue-700",
  medium: "bg-yellow-100 text-yellow-700",
  low: "bg-red-100 text-red-700",
};

const LEVEL_LABELS: Record<DORALevel, string> = {
  elite: "Elite",
  high: "High",
  medium: "Medium",
  low: "Low",
};

interface MetricCardProps {
  title: string;
  value: string;
  subtitle: string;
  rating: DORALevel;
  description?: string;
}

export function MetricCard({
  title,
  value,
  subtitle,
  rating,
  description,
}: MetricCardProps) {
  return (
    <div
      className={`rounded-xl border-2 p-6 ${LEVEL_COLORS[rating]} flex flex-col gap-2`}
    >
      <div className="flex items-start justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide opacity-70">
          {title}
        </h3>
        <span
          className={`text-xs font-bold px-2 py-1 rounded-full ${BADGE_COLORS[rating]}`}
        >
          {LEVEL_LABELS[rating]}
        </span>
      </div>
      <p className="text-3xl font-bold">{value}</p>
      <p className="text-sm opacity-70">{subtitle}</p>
      {description && <p className="text-xs opacity-60 mt-1">{description}</p>}
    </div>
  );
}
