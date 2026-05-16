"use client";
import { useState, useEffect, useCallback } from "react";

type VisionHealth = { status: string; workers: string[] } | { error: string };
type WebhookEvent = { type: string; payload: Record<string, unknown>; receivedAt: string };
type LogEntry = {
  id: string;
  seatId: string;
  isOccupied: boolean;
  timestamp: string;
  seat: { label: string; cameraId: string };
};

type DebugData = {
  visionHealth: VisionHealth;
  webhookLog: WebhookEvent[];
  recentLogs: LogEntry[];
};

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return `${Math.floor(diff / 1000)}s ago`;
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  return `${Math.floor(diff / 3_600_000)}h ago`;
}

export default function DebugPage() {
  const [data, setData] = useState<DebugData | null>(null);
  const [loading, setLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/debug");
    if (res.ok) setData(await res.json());
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = setInterval(load, 3000);
    return () => clearInterval(id);
  }, [autoRefresh, load]);

  const health = data?.visionHealth;
  const isHealthy = health && !("error" in health) && (health as { status: string }).status === "ok";
  const workers = isHealthy ? (health as { workers: string[] }).workers : [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-white">Debug</h2>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-gray-400 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="accent-indigo-500"
            />
            Auto-refresh (3s)
          </label>
          <button
            onClick={load}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg bg-gray-800 text-sm text-gray-300 hover:text-white transition-colors disabled:opacity-50"
          >
            {loading ? "Loading..." : "Refresh"}
          </button>
        </div>
      </div>

      {/* Vision health */}
      <section className="p-5 rounded-xl bg-gray-900 border border-gray-800 space-y-3">
        <h3 className="text-sm font-medium text-white flex items-center gap-2">
          Vision service
          {data && (
            <span className={`w-2 h-2 rounded-full ${isHealthy ? "bg-emerald-400" : "bg-red-500"}`} />
          )}
        </h3>
        {!data ? (
          <p className="text-gray-600 text-sm">Loading...</p>
        ) : "error" in health! ? (
          <p className="text-red-400 text-sm font-mono">{(health as { error: string }).error}</p>
        ) : (
          <>
            <p className="text-gray-400 text-sm">
              <span className="text-white font-medium">{workers.length}</span> active worker{workers.length !== 1 ? "s" : ""}
            </p>
            {workers.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {workers.map((id) => (
                  <span key={id} className="px-2 py-1 rounded bg-gray-800 text-gray-300 text-xs font-mono">
                    {id.slice(0, 12)}…
                  </span>
                ))}
              </div>
            )}
            {workers.length === 0 && (
              <p className="text-yellow-500 text-xs">No camera workers running — activate an event on the Event page first.</p>
            )}
          </>
        )}
      </section>

      {/* Live webhook log */}
      <section className="p-5 rounded-xl bg-gray-900 border border-gray-800 space-y-3">
        <h3 className="text-sm font-medium text-white">
          Incoming webhook events
          <span className="ml-2 text-gray-500 text-xs font-normal">(last 100, in-memory)</span>
        </h3>
        {!data?.webhookLog.length ? (
          <p className="text-gray-600 text-sm">No events received yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-500 text-left border-b border-gray-800">
                  <th className="pb-2 pr-4 font-normal">Time</th>
                  <th className="pb-2 pr-4 font-normal">Type</th>
                  <th className="pb-2 font-normal">Payload</th>
                </tr>
              </thead>
              <tbody>
                {data.webhookLog.map((ev, i) => (
                  <tr key={i} className="border-b border-gray-800/50">
                    <td className="py-1.5 pr-4 text-gray-500 whitespace-nowrap">{timeAgo(ev.receivedAt)}</td>
                    <td className="py-1.5 pr-4 font-mono text-indigo-400">{ev.type}</td>
                    <td className="py-1.5 font-mono text-gray-400 break-all">
                      {JSON.stringify(ev.payload)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* DB seat state log */}
      <section className="p-5 rounded-xl bg-gray-900 border border-gray-800 space-y-3">
        <h3 className="text-sm font-medium text-white">
          Seat state log
          <span className="ml-2 text-gray-500 text-xs font-normal">(last 50 from DB)</span>
        </h3>
        {!data?.recentLogs.length ? (
          <p className="text-gray-600 text-sm">No state changes recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-500 text-left border-b border-gray-800">
                  <th className="pb-2 pr-4 font-normal">Time</th>
                  <th className="pb-2 pr-4 font-normal">Seat</th>
                  <th className="pb-2 font-normal">State</th>
                </tr>
              </thead>
              <tbody>
                {data.recentLogs.map((log) => (
                  <tr key={log.id} className="border-b border-gray-800/50">
                    <td className="py-1.5 pr-4 text-gray-500 whitespace-nowrap">{timeAgo(log.timestamp)}</td>
                    <td className="py-1.5 pr-4 font-mono text-gray-300">{log.seat.label}</td>
                    <td className="py-1.5">
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${log.isOccupied ? "bg-red-900/60 text-red-300" : "bg-emerald-900/60 text-emerald-300"}`}>
                        {log.isOccupied ? "occupied" : "available"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
