"use client";
import { useEffect, useState } from "react";

export default function ReportsPage() {
  const [reports, setReports] = useState<any[]>([]);
  const [generating, setGenerating] = useState(false);

  async function load() {
    const res = await fetch("/api/reports");
    const data = await res.json();
    setReports(data.reports || []);
  }

  useEffect(() => { load(); }, []);

  async function generate() {
    setGenerating(true);
    await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ days: 7 })
    });
    setGenerating(false);
    load();
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Voice-of-Customer Reports</h1>
        <button onClick={generate} disabled={generating} className="bg-brand-500 text-white rounded-lg px-4 py-2 text-sm disabled:opacity-50">
          {generating ? "Generating..." : "Generate weekly report"}
        </button>
      </div>

      <div className="space-y-4">
        {reports.map((r) => {
          const content = JSON.parse(r.contentJson);
          return (
            <div key={r.id} className="bg-white border rounded-xl p-5">
              <h2 className="font-semibold mb-2">{r.title}</h2>
              <pre className="text-sm text-gray-700 whitespace-pre-wrap font-sans">{content.narrative}</pre>
            </div>
          );
        })}
        {reports.length === 0 && <p className="text-sm text-gray-400">No reports yet — generate your first one above.</p>}
      </div>
    </div>
  );
}
