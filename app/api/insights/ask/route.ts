import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { answerFromFeedback } from "@/lib/ai";
import { cosineSimilarity, deserializeVector, toVector } from "@/lib/similarity";

const TOP_K = 8;

export async function POST(req: Request) {
  const s = await requireSession();
  if ("error" in s) return s.error;

  const { question } = await req.json();
  if (!question || typeof question !== "string") {
    return NextResponse.json({ error: "Question is required" }, { status: 400 });
  }

  // Retrieve: pull all embeddings for this workspace, score by cosine similarity
  const embeddings = await prisma.embedding.findMany({
    where: { feedback: { workspaceId: s.workspaceId } },
    include: { feedback: true }
  });

  const qVector = toVector(question);
  const scored = embeddings
    .map((e) => ({
      feedback: e.feedback,
      score: cosineSimilarity(qVector, deserializeVector(e.vector))
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, TOP_K);

  // Fallback: if nothing scored (very short/generic question), use most recent items
  const retrieved = scored.length > 0
    ? scored.map((s) => s.feedback)
    : await prisma.feedback.findMany({
        where: { workspaceId: s.workspaceId },
        orderBy: { createdAt: "desc" },
        take: TOP_K
      });

  try {
    const { answer, usedIds } = await answerFromFeedback(
      question,
      retrieved.map((f) => ({ id: f.id, content: f.content, channel: f.channel, sentiment: f.sentiment }))
    );

    const citedItems = retrieved.filter((f) => usedIds.includes(f.id));

    return NextResponse.json({ answer, citedItems });
  } catch (err: any) {
    console.error("Ask LOOP error:", err?.message || err);
    const isRateLimit = err?.message?.includes("429") || err?.message?.includes("quota");
    return NextResponse.json(
      { error: isRateLimit ? "AI service is at its daily free-tier limit — try again later." : `AI service failed: ${err?.message || "unknown error"}` },
      { status: 503 }
    );
  }
}
