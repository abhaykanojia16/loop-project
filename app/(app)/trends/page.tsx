"use client";
import { useEffect, useState } from "react";
import Link from "next/link";

export default function TrendsPage() {
  const [themes, setThemes] = useState<any[]>([]);

  useEffect(() => {
    fetch("/api/themes").then((r) => r.json()).then((d) => setThemes(d.themes || []));
  }, []);

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Trends</h1>
      {themes.length === 0 && <p className="text-gray-500">No themes yet — add feedback first.</p>}
      <div className="grid grid-cols-2 gap-4">
        {themes.map((t) => (
          <Link
            key={t.id}
            href={`/inbox?themeId=${t.id}`}
            className="bg-white border rounded-xl p-4 shadow-sm hover:shadow-md transition"
          >
            <div className="flex justify-between items-start">
              <h2 className="font-medium">{t.name}</h2>
              {t.spikePct !== 0 && (
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${t.spikePct > 0 ? "bg-red-100 text-red-600" : "bg-green-100 text-green-600"}`}>
                  {t.spikePct > 0 ? "▲" : "▼"} {Math.abs(t.spikePct)}%
                </span>
              )}
            </div>
            <p className="text-sm text-gray-500 mt-1">{t.count} total items · {t.recent} this week</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
