"use client";
import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";

const STATUS_OPTIONS = ["NEW", "REVIEWED", "ACTIONED"];

export default function InboxPage() {
  return (
    <Suspense fallback={<p className="text-gray-500">Loading inbox...</p>}>
      <InboxContent />
    </Suspense>
  );
}

function InboxContent() {
  const searchParams = useSearchParams();
  const { data: session } = useSession();
  const role = (session?.user as any)?.role;
  const canEdit = role === "ADMIN" || role === "ANALYST";
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({
    channel: "", sentiment: "", status: "", search: "", themeId: searchParams.get("themeId") || ""
  });
  const [showForm, setShowForm] = useState(false);
  const [newContent, setNewContent] = useState("");
  const [newChannel, setNewChannel] = useState("Support ticket");
  const [csvText, setCsvText] = useState("");
  const [importMsg, setImportMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const params = new URLSearchParams({ page: String(page), ...cleanFilters(filters) });
    const res = await fetch(`/api/feedback?${params}`);
    const data = await res.json();
    setItems(data.items || []);
    setTotal(data.total || 0);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, filters]);

  function cleanFilters(f: typeof filters) {
    const out: Record<string, string> = {};
    Object.entries(f).forEach(([k, v]) => { if (v) out[k] = v; });
    return out;
  }

  async function addFeedback() {
    if (!newContent.trim()) return;
    setBusy(true);
    await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: newContent, channel: newChannel })
    });
    setNewContent("");
    setShowForm(false);
    setBusy(false);
    setPage(1);
    load();
  }

  async function importCsv() {
    if (!csvText.trim()) return;
    setBusy(true);
    const res = await fetch("/api/feedback/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csvText })
    });
    const data = await res.json();
    setImportMsg(`Imported ${data.imported} of ${data.totalRows} rows (${data.failed} failed).`);
    setCsvText("");
    setBusy(false);
    setPage(1);
    load();
  }

  async function seedChannel() {
    setBusy(true);
    await fetch("/api/feedback/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csvText: SIMULATED_CHANNEL_CSV })
    });
    setBusy(false);
    setPage(1);
    load();
  }

  async function changeStatus(id: string, status: string) {
    await fetch(`/api/feedback/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status })
    });
    load();
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-bold">Inbox</h1>
        {canEdit && (
          <div className="space-x-2">
            <button onClick={seedChannel} disabled={busy} className="text-sm border rounded-lg px-3 py-1.5">
              Simulate channel import
            </button>
            <button
              onClick={() => setShowForm((v) => !v)}
              className="text-sm bg-brand-500 text-white rounded-lg px-3 py-1.5"
            >
              + Add feedback
            </button>
          </div>
        )}
      </div>

      {showForm && (
        <div className="bg-white border rounded-xl p-4 mb-4 space-y-2">
          <textarea
            className="w-full border rounded-lg p-2 text-sm"
            placeholder="Feedback content..."
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
          />
          <div className="flex gap-2 items-center">
            <select value={newChannel} onChange={(e) => setNewChannel(e.target.value)} className="border rounded-lg p-2 text-sm">
              {["Support ticket", "App store review", "NPS survey", "Sales call note", "Community post"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <button onClick={addFeedback} disabled={busy} className="bg-brand-500 text-white rounded-lg px-4 py-2 text-sm">
              {busy ? "Classifying..." : "Submit"}
            </button>
          </div>
        </div>
      )}

      {canEdit && (
      <div className="bg-white border rounded-xl p-4 mb-4">
        <p className="text-sm font-medium mb-2">Bulk CSV import (columns: content, channel, customer_label)</p>
        <textarea
          className="w-full border rounded-lg p-2 text-xs font-mono h-20"
          placeholder="content,channel,customer_label&#10;&quot;Onboarding was confusing&quot;,Support ticket,Acme Co"
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
        />
        <button onClick={importCsv} disabled={busy} className="mt-2 text-sm border rounded-lg px-3 py-1.5">
          Import CSV
        </button>
        {importMsg && <span className="ml-3 text-sm text-gray-500">{importMsg}</span>}
      </div>
      )}

      <div className="flex gap-2 mb-4">
        <input
          placeholder="Search..."
          className="border rounded-lg px-3 py-1.5 text-sm"
          value={filters.search}
          onChange={(e) => { setPage(1); setFilters({ ...filters, search: e.target.value }); }}
        />
        <select
          className="border rounded-lg px-2 py-1.5 text-sm"
          value={filters.sentiment}
          onChange={(e) => { setPage(1); setFilters({ ...filters, sentiment: e.target.value }); }}
        >
          <option value="">All sentiment</option>
          <option value="POS">Positive</option>
          <option value="NEU">Neutral</option>
          <option value="NEG">Negative</option>
        </select>
        <select
          className="border rounded-lg px-2 py-1.5 text-sm"
          value={filters.status}
          onChange={(e) => { setPage(1); setFilters({ ...filters, status: e.target.value }); }}
        >
          <option value="">All status</option>
          {STATUS_OPTIONS.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      <div className="bg-white border rounded-xl divide-y">
        {items.map((f) => {
          const sentimentLabel = f.sentiment === "POS" ? "POSITIVE" : f.sentiment === "NEG" ? "NEGATIVE" : f.sentiment === "NEU" ? "NEUTRAL" : "...";
          const sentimentColor = f.sentiment === "POS" ? "bg-green-900/50 text-green-400" : f.sentiment === "NEG" ? "bg-red-900/50 text-red-400" : "bg-slate-700 text-slate-300";
          const cardBorder = f.sentiment === "POS" ? "border-l-4 border-l-green-500" : f.sentiment === "NEG" ? "border-l-4 border-l-red-500" : "border-l-4 border-l-slate-600";
          return (
            <div key={f.id} className={`p-4 ${cardBorder}`}>
              <div className="flex justify-between items-start mb-2 gap-4">
                <p className="text-sm font-medium">{f.content}</p>
                <span className={`text-xs font-semibold px-2 py-1 rounded-full whitespace-nowrap ${sentimentColor}`}>
                  {sentimentLabel}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded-lg">{f.channel}</span>
                {f.themes?.map((t: any) => (
                  <span key={t.theme.id} className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded-lg">
                    {t.theme.name}
                  </span>
                ))}
                {f.featureArea && (
                  <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded-lg">{f.featureArea}</span>
                )}
                {canEdit ? (
                  <select
                    value={f.status}
                    onChange={(e) => changeStatus(f.id, e.target.value)}
                    className="text-xs border rounded-lg px-2 py-1 bg-white"
                  >
                    {STATUS_OPTIONS.map((s) => <option key={s}>{s}</option>)}
                  </select>
                ) : (
                  <span className="text-xs bg-gray-100 text-gray-500 px-2 py-1 rounded-lg">{f.status}</span>
                )}
                <span className="text-xs text-gray-400 ml-auto">
                  {new Date(f.createdAt).toLocaleDateString()}
                </span>
              </div>
            </div>
          );
        })}
        {items.length === 0 && <p className="p-4 text-sm text-gray-400">No feedback matches these filters.</p>}
      </div>

      <div className="flex justify-between items-center mt-4 text-sm">
        <span>{total} total</span>
        <div className="space-x-2">
          <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="border rounded px-2 py-1 disabled:opacity-40">Prev</button>
          <button disabled={page * 20 >= total} onClick={() => setPage((p) => p + 1)} className="border rounded px-2 py-1 disabled:opacity-40">Next</button>
        </div>
      </div>
    </div>
  );
}

const SIMULATED_CHANNEL_CSV = `content,channel,customer_label
"The mobile app crashes every time I try to upload a photo.",App store review,
"Support was fast and friendly, resolved my issue in minutes.",Support ticket,
"We need SSO support before renewing our contract.",Sales call note,Acme Corp
"Exporting reports to PDF has been broken for two weeks.",Support ticket,
"Love the new dashboard redesign, much cleaner.",Community post,
"Onboarding flow is confusing, took me 20 minutes to invite my team.",NPS survey,`;