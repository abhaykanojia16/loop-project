import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireSession, forbidden } from "@/lib/session";
import { hasRole } from "@/lib/auth";
import { generateReportNarrative } from "@/lib/ai";

export async function GET() {
  const s = await requireSession();
  if ("error" in s) return s.error;

  const reports = await prisma.report.findMany({
    where: { workspaceId: s.workspaceId },
    orderBy: { createdAt: "desc" }
  });
  return NextResponse.json({ reports });
}

export async function POST(req: Request) {
  const s = await requireSession();
  if ("error" in s) return s.error;
  if (!hasRole(s.role, "ANALYST")) return forbidden();

  const { days = 7 } = await req.json().catch(() => ({}));
  const periodEnd = new Date();
  const periodStart = new Date(periodEnd.getTime() - days * 86400000);
  const priorStart = new Date(periodStart.getTime() - days * 86400000);

  const [items, priorItems, themeCounts] = await Promise.all([
    prisma.feedback.findMany({
      where: { workspaceId: s.workspaceId, createdAt: { gte: periodStart, lte: periodEnd } },
      include: { themes: { include: { theme: true } } }
    }),
    prisma.feedback.findMany({
      where: { workspaceId: s.workspaceId, createdAt: { gte: priorStart, lt: periodStart } }
    }),
    prisma.feedbackTheme.groupBy({
      by: ["themeId"],
      where: { feedback: { workspaceId: s.workspaceId, createdAt: { gte: periodStart, lte: periodEnd } } },
      _count: true
    })
  ]);

  const themes = await prisma.theme.findMany({ where: { workspaceId: s.workspaceId } });
  const topThemes = themeCounts
    .map((tc) => ({
      name: themes.find((t) => t.id === tc.themeId)?.name || "Unknown",
      count: tc._count
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const sentimentBreakdown = {
    POS: items.filter((i) => i.sentiment === "POS").length,
    NEU: items.filter((i) => i.sentiment === "NEU").length,
    NEG: items.filter((i) => i.sentiment === "NEG").length
  };

  const negPctNow = items.length ? (sentimentBreakdown.NEG / items.length) * 100 : 0;
  const negPctPrior = priorItems.length
    ? (priorItems.filter((i) => i.sentiment === "NEG").length / priorItems.length) * 100
    : 0;
  const sentimentDeltaPct = Math.round(negPctNow - negPctPrior);

  const sampleQuotes = items
    .filter((i) => i.sentiment === "NEG")
    .slice(0, 3)
    .map((i) => i.content.slice(0, 140));

  const periodLabel = `${periodStart.toLocaleDateString()} – ${periodEnd.toLocaleDateString()}`;

  const narrative = await generateReportNarrative({
    totalItems: items.length,
    periodLabel,
    topThemes,
    sentimentBreakdown,
    sentimentDeltaPct,
    sampleQuotes
  });

  const report = await prisma.report.create({
    data: {
      title: `Voice of Customer — ${periodLabel}`,
      periodStart,
      periodEnd,
      contentJson: JSON.stringify({ narrative, topThemes, sentimentBreakdown, sentimentDeltaPct, totalItems: items.length }),
      workspaceId: s.workspaceId,
      generatedBy: s.user.id
    }
  });

  return NextResponse.json({ report });
}
