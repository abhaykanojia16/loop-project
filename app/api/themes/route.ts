import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";

export async function GET() {
  const s = await requireSession();
  if ("error" in s) return s.error;

  const themes = await prisma.theme.findMany({
    where: { workspaceId: s.workspaceId },
    include: { _count: { select: { feedback: true } } }
  });

  // Simple trend: count items from this theme in last 7 days vs previous 7 days
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 86400000);
  const twoWeeksAgo = new Date(now.getTime() - 14 * 86400000);

  const data = await Promise.all(
    themes.map(async (t) => {
      const [recent, prior] = await Promise.all([
        prisma.feedbackTheme.count({
          where: { themeId: t.id, feedback: { createdAt: { gte: weekAgo } } }
        }),
        prisma.feedbackTheme.count({
          where: { themeId: t.id, feedback: { createdAt: { gte: twoWeeksAgo, lt: weekAgo } } }
        })
      ]);
      const rawSpike = prior === 0 ? (recent > 0 ? 100 : 0) : Math.round(((recent - prior) / prior) * 100);
      // Only treat it as a genuine spike if there's a meaningful sample (≥2 recent
      // items) — otherwise 0→1 items reads as a misleading "100% spike".
      const isSignificant = recent >= 2 && rawSpike >= 50;
      const spike = isSignificant ? rawSpike : 0;
      return { id: t.id, name: t.name, color: t.color, count: t._count.feedback, recent, prior, spikePct: spike };
    })
  );

  return NextResponse.json({ themes: data.sort((a, b) => b.count - a.count) });
}
