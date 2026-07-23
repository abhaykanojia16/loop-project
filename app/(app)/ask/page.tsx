"use client";
import { useState } from "react";

export default function AskPage() {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<{ question: string; answer: string; citedItems: any[] }[]>([]);

  async function ask() {
    if (!question.trim()) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/insights/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question })
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Something went wrong — the AI service may be busy or out of quota. Try again shortly.");
      } else {
        const data = await res.json();
        setHistory((h) => [{ question, answer: data.answer, citedItems: data.citedItems || [] }, ...h]);
        setQuestion("");
      }
    } catch (err) {
      setError("Network error — please try again.");
    }
    setLoading(false);
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Ask LOOP</h1>
      <div className="flex gap-2 mb-6">
        <input
          className="flex-1 border rounded-lg px-3 py-2 text-sm"
          placeholder="What are users saying about onboarding?"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && ask()}
        />
        <button onClick={ask} disabled={loading} className="bg-brand-500 text-white rounded-lg px-4 py-2 text-sm disabled:opacity-50">
          {loading ? "Thinking..." : "Ask"}
        </button>
      </div>
      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}
      <div className="space-y-6">
        {history.map((h, i) => (
          <div key={i} className="bg-white border rounded-xl p-4">
            <p className="font-medium text-sm mb-2">{h.question}</p>
            <p className="text-sm text-gray-700 mb-3 whitespace-pre-wrap">{h.answer}</p>
            {h.citedItems.length > 0 && (
              <div className="border-t pt-2 space-y-1">
                <p className="text-xs text-gray-400 mb-1">Sources:</p>
                {h.citedItems.map((c: any) => (
                  <p key={c.id} className="text-xs text-gray-500">· {c.content}</p>
                ))}
              </div>
            )}
          </div>
        ))}
        {history.length === 0 && (
          <p className="text-sm text-gray-400">
            Ask a question in plain English — answers are grounded only in your actual feedback data.
          </p>
        )}
      </div>
    </div>
  );
}
