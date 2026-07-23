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
        {themes.map((t) => {
          const pctColor = t.spikePct > 0 ? "text-red-600" : t.spikePct < 0 ? "text-green-600" : "text-gray-500";
          const pctSign = t.spikePct > 0 ? "+" : "";
          return (
            <Link
              key={t.id}
              href={`/inbox?themeId=${t.id}`}
              className="bg-white border rounded-xl p-5 shadow-sm hover:shadow-md transition"
            >
              <div className="flex justify-between items-start mb-2">
                <h2 className="font-semibold text-lg">{t.name}</h2>
                {t.isSpiking && (
                  <span className="text-xs font-semibold px-2 py-1 rounded-full bg-red-100 text-red-600 whitespace-nowrap">
                    🔥 Spiking
                  </span>
                )}
              </div>
              <div className="text-3xl font-bold mb-1">{t.count}</div>
              <p className="text-sm text-gray-400 mb-2">total items</p>
              <p className="text-sm">
                {t.recent} this period vs {t.prior} last period{" "}
                <span className={`font-medium ${pctColor}`}>({pctSign}{t.spikePct}%)</span>
              </p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
