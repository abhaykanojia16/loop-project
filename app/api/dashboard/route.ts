import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";

export async function GET() {
  const s = await requireSession();
  if ("error" in s) return s.error;

  const items = await prisma.feedback.findMany({ where: { workspaceId: s.workspaceId } });

  const total = items.length;
  const negPct = total ? Math.round((items.filter((i) => i.sentiment === "NEG").length / total) * 100) : 0;
  const weekAgo = new Date(Date.now() - 7 * 86400000);
  const newThisWeek = items.filter((i) => i.createdAt >= weekAgo).length;

  // Volume over time (last 14 days)
  const volumeMap: Record<string, number> = {};
  for (let d = 13; d >= 0; d--) {
    const day = new Date(Date.now() - d * 86400000).toISOString().slice(0, 10);
    volumeMap[day] = 0;
  }
  items.forEach((i) => {
    const day = i.createdAt.toISOString().slice(0, 10);
    if (day in volumeMap) volumeMap[day]++;
  });
  const volumeOverTime = Object.entries(volumeMap).map(([date, count]) => ({ date, count }));

  const sentimentBreakdown = [
    { name: "Positive", value: items.filter((i) => i.sentiment === "POS").length },
    { name: "Neutral", value: items.filter((i) => i.sentiment === "NEU").length },
    { name: "Negative", value: items.filter((i) => i.sentiment === "NEG").length }
  ];

  const themeCounts: Record<string, number> = {};
  const feedbackThemes = await prisma.feedbackTheme.findMany({
    where: { feedback: { workspaceId: s.workspaceId } },
    include: { theme: true }
  });
  feedbackThemes.forEach((ft) => {
    themeCounts[ft.theme.name] = (themeCounts[ft.theme.name] || 0) + 1;
  });
  const topThemes = Object.entries(themeCounts)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  return NextResponse.json({
    stats: { total, negPct, newThisWeek },
    volumeOverTime,
    sentimentBreakdown,
    topThemes
  });
}
