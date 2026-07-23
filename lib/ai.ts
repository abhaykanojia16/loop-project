import { GoogleGenerativeAI } from "@google/generative-ai";
import { z } from "zod";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");
const MODEL = "gemini-2.5-flash-lite";

function getModel() {
  return genAI.getGenerativeModel({ model: MODEL });
}

function stripFences(text: string) {
  return text.replace(/```json|```/g, "").trim();
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Gemini's free tier occasionally returns transient "model overloaded" (503)
// errors. Retry once after a short delay before giving up.
async function callGeminiWithRetry(prompt: string): Promise<string> {
  const model = getModel();
  try {
    const res = await model.generateContent(prompt);
    return res.response.text();
  } catch (err: any) {
    const isRateLimit = err?.message?.includes("429") || err?.message?.includes("quota");
    // A quota/rate-limit error won't resolve within a few seconds, so retrying
    // just risks a slow hang — fail fast instead. Only retry generic transient
    // errors (like a brief 503 overload).
    if (isRateLimit) throw err;
    await sleep(2000);
    const res = await model.generateContent(prompt);
    return res.response.text();
  }
}

// ---------- AI1: Auto-classification ----------

const ClassificationSchema = z.object({
  sentiment: z.enum(["POS", "NEU", "NEG"]),
  sentimentScore: z.number().min(-1).max(1),
  themes: z.array(z.string()).min(1),
  featureArea: z.string(),
  rationale: z.string()
});

export type Classification = z.infer<typeof ClassificationSchema>;

export async function classifyFeedback(
  content: string,
  existingThemeNames: string[]
): Promise<Classification> {
  const prompt = `You are classifying a single piece of customer feedback for a product analytics tool.

Feedback: """${content}"""

Existing theme names in this workspace (reuse these if they fit, only invent a new short theme name if nothing fits):
${existingThemeNames.length ? existingThemeNames.join(", ") : "(none yet)"}

Return ONLY valid JSON, no markdown fences, no preamble, matching exactly this shape:
{
  "sentiment": "POS" | "NEU" | "NEG",
  "sentimentScore": number between -1 and 1,
  "themes": [string, ...],
  "featureArea": string (a short 1-3 word label, e.g. "Onboarding", "Billing", "Mobile App"),
  "rationale": string (one short sentence)
}`;

  const attempt = async () => {
    const model = getModel();
    const res = await model.generateContent(prompt);
    const text = res.response.text();
    const parsed = JSON.parse(stripFences(text));
    return ClassificationSchema.parse(parsed);
  };

  try {
    return await attempt();
  } catch {
    // retry once, then fall back to a safe default so ingestion never blocks
    try {
      return await attempt();
    } catch {
      return {
        sentiment: "NEU",
        sentimentScore: 0,
        themes: ["Uncategorized"],
        featureArea: "Uncategorized",
        rationale: "Automatic classification failed; flagged for manual review."
      };
    }
  }
}

// ---------- AI3: Ask LOOP (grounded Q&A) ----------

export async function answerFromFeedback(
  question: string,
  retrievedItems: { id: string; content: string; channel: string; sentiment: string | null }[]
) {
  if (retrievedItems.length === 0) {
    return {
      answer:
        "I couldn't find any feedback related to that question in this workspace yet.",
      usedIds: [] as string[]
    };
  }

  const context = retrievedItems
    .map((f, i) => `[${i + 1}] (id:${f.id}, channel:${f.channel}, sentiment:${f.sentiment}) ${f.content}`)
    .join("\n");

  const prompt = `You are "Ask LOOP", answering a product manager's question using ONLY the customer feedback provided below. Do not invent feedback that isn't listed. If the provided feedback doesn't answer the question, say so plainly.

Feedback items:
${context}

Question: ${question}

Answer in 2-4 sentences, and reference specific items by their bracket number, e.g. "[1][3]". Be concrete and specific.`;

  const answer = await callGeminiWithRetry(prompt);
  return { answer, usedIds: retrievedItems.map((f) => f.id) };
}

// ---------- AI4: Voice-of-Customer report ----------

export async function generateReportNarrative(stats: {
  totalItems: number;
  periodLabel: string;
  topThemes: { name: string; count: number }[];
  sentimentBreakdown: { POS: number; NEU: number; NEG: number };
  sentimentDeltaPct: number;
  sampleQuotes: string[];
}) {
  const prompt = `Write a concise Voice-of-Customer report a product manager could forward to leadership without editing.

Data for ${stats.periodLabel} (use ONLY these real numbers, do not invent any statistics):
- Total feedback items: ${stats.totalItems}
- Top themes: ${stats.topThemes.map((t) => `${t.name} (${t.count})`).join(", ")}
- Sentiment breakdown: ${stats.sentimentBreakdown.POS} positive, ${stats.sentimentBreakdown.NEU} neutral, ${stats.sentimentBreakdown.NEG} negative
- Sentiment change vs previous period: ${stats.sentimentDeltaPct > 0 ? "+" : ""}${stats.sentimentDeltaPct}%
- Sample verbatim quotes: ${stats.sampleQuotes.map((q) => `"${q}"`).join(" / ")}

Structure the report with these sections: Summary, Top Themes, Sentiment Shift, Notable Quotes, Recommended Actions. Keep it under 350 words. Plain text, no markdown headers needed beyond simple line breaks with section titles in caps.`;

  return await callGeminiWithRetry(prompt);
}
