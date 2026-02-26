"use client";

import { useState, useEffect, useCallback } from "react";
import { FourKeysMetrics } from "../../src/metrics/four-keys";
import { SPACEMetrics } from "../../src/metrics/space";
import { PeriodSelector } from "./components/PeriodSelector";
import { FourKeysSection } from "./components/FourKeysSection";
import { SPACESection } from "./components/SPACESection";

export default function DashboardPage() {
  const [period, setPeriod] = useState(30);
  const [metricsData, setMetricsData] = useState<FourKeysMetrics | null>(null);
  const [spaceData, setSpaceData] = useState<SPACEMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSynced, setLastSynced] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [metricsRes, spaceRes] = await Promise.all([
        fetch(`/api/metrics?period=${period}`),
        fetch(`/api/space?period=${period}`),
      ]);

      if (!metricsRes.ok || !spaceRes.ok) {
        throw new Error("Failed to fetch data");
      }

      const [metrics, space] = await Promise.all([
        metricsRes.json() as Promise<FourKeysMetrics>,
        spaceRes.json() as Promise<SPACEMetrics>,
      ]);

      setMetricsData(metrics);
      setSpaceData(space);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      const result = await res.json() as { success: boolean; message: string };
      if (result.success) {
        setLastSynced(new Date().toLocaleTimeString());
        await fetchData();
      } else {
        setError(`Sync failed: ${result.message}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Team Metrics Dashboard</h1>
            <p className="text-sm text-gray-500">Four Keys + SPACE Framework</p>
          </div>
          <div className="flex items-center gap-4">
            <PeriodSelector period={period} onChange={setPeriod} />
            <button
              onClick={handleSync}
              disabled={syncing}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gray-900 text-white text-sm font-medium hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {syncing ? (
                <>
                  <Spinner />
                  Syncing...
                </>
              ) : (
                <>
                  <SyncIcon />
                  Sync Now
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
        {lastSynced && (
          <p className="text-xs text-gray-400 text-right -mt-4">
            Last synced: {lastSynced}
          </p>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center py-32 gap-4">
            <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
            <p className="text-gray-500 text-sm">Loading metrics...</p>
          </div>
        ) : (
          <>
            {metricsData && <FourKeysSection data={metricsData} />}
            {spaceData && <SPACESection data={spaceData} />}

            {!metricsData && !spaceData && (
              <EmptyState onSync={handleSync} syncing={syncing} />
            )}
          </>
        )}
      </main>
    </div>
  );
}

function EmptyState({
  onSync,
  syncing,
}: {
  onSync: () => void;
  syncing: boolean;
}) {
  return (
    <div className="text-center py-32">
      <div className="text-6xl mb-4">📊</div>
      <h2 className="text-xl font-semibold text-gray-700 mb-2">No data yet</h2>
      <p className="text-gray-500 mb-6 max-w-md mx-auto">
        Configure your GitHub and Jira credentials in <code className="bg-gray-100 px-1 rounded">.env</code>, then click{" "}
        <strong>Sync Now</strong> to start collecting metrics.
      </p>
      <button
        onClick={onSync}
        disabled={syncing}
        className="px-6 py-3 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 disabled:opacity-50 transition-colors"
      >
        {syncing ? "Syncing..." : "Sync Now"}
      </button>
    </div>
  );
}

function Spinner() {
  return (
    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
  );
}

function SyncIcon() {
  return (
    <svg
      className="w-4 h-4"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
      />
    </svg>
  );
}
