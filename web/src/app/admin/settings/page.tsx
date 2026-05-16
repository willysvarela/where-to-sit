"use client";
import { useState, useEffect } from "react";

const SETTINGS_META = [
  {
    key: "FRAME_INTERVAL_SECONDS",
    label: "Frame interval",
    description: "How often the AI analyzes a frame (seconds)",
    type: "number",
    min: 1,
    max: 60,
    step: 1,
  },
  {
    key: "CONFIDENCE_THRESHOLD",
    label: "Confidence threshold",
    description: "Minimum YOLO confidence to count as a detection (0–1)",
    type: "number",
    min: 0.1,
    max: 1.0,
    step: 0.05,
  },
  {
    key: "CONSECUTIVE_FRAMES",
    label: "Consecutive frames",
    description: "Number of consecutive detections before confirming state change",
    type: "number",
    min: 1,
    max: 10,
    step: 1,
  },
];

export default function SettingsPage() {
  const [values, setValues] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/settings").then((r) => r.json()).then(setValues);
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    setSaved(true);
    setLoading(false);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div className="max-w-lg">
      <h2 className="text-lg font-semibold text-white mb-6">Settings</h2>

      <form onSubmit={save} className="space-y-6">
        {SETTINGS_META.map((setting) => (
          <div key={setting.key}>
            <label className="block text-sm font-medium text-white mb-1">{setting.label}</label>
            <p className="text-xs text-gray-500 mb-2">{setting.description}</p>
            <input
              type={setting.type}
              min={setting.min}
              max={setting.max}
              step={setting.step}
              value={values[setting.key] ?? ""}
              onChange={(e) => setValues({ ...values, [setting.key]: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-gray-900 border border-gray-800 text-white text-sm focus:outline-none focus:border-indigo-500"
            />
          </div>
        ))}

        <button
          type="submit"
          disabled={loading}
          className="px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm text-white transition-colors disabled:opacity-50"
        >
          {saved ? "Saved!" : loading ? "Saving..." : "Save settings"}
        </button>
      </form>

      <div className="mt-8 p-4 rounded-xl bg-gray-900 border border-gray-800">
        <p className="text-xs text-gray-500">
          These settings take effect on the next event activation. Changes don&apos;t restart currently running camera workers.
        </p>
      </div>
    </div>
  );
}
