"use client";

interface PeriodSelectorProps {
  period: number;
  onChange: (period: number) => void;
}

const PRESETS = [
  { label: "14 days", value: 14 },
  { label: "30 days", value: 30 },
  { label: "60 days", value: 60 },
  { label: "90 days", value: 90 },
];

export function PeriodSelector({ period, onChange }: PeriodSelectorProps) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-gray-500 font-medium">Period:</span>
      <div className="flex rounded-lg border border-gray-200 overflow-hidden">
        {PRESETS.map((p) => (
          <button
            key={p.value}
            onClick={() => onChange(p.value)}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              period === p.value
                ? "bg-gray-900 text-white"
                : "bg-white text-gray-600 hover:bg-gray-50"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}
