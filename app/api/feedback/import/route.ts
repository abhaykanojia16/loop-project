import { NextResponse } from "next/server";
import Papa from "papaparse";
import { prisma } from "@/lib/db";
import { requireSession, forbidden } from "@/lib/session";
import { hasRole } from "@/lib/auth";
import { classifyFeedback } from "@/lib/ai";
import { applyClassification } from "@/lib/classification";
import { serializeVector, toVector } from "@/lib/similarity";

export async function POST(req: Request) {
  const s = await requireSession();
  if ("error" in s) return s.error;
  if (!hasRole(s.role, "ANALYST")) return forbidden();

  const { csvText } = await req.json();
  const parsed = Papa.parse<Record<string, string>>(csvText, { header: true, skipEmptyLines: true });

  let imported = 0;
  let failed = 0;
  const existingThemes = await prisma.theme.findMany({ where: { workspaceId: s.workspaceId } });
  const themeNames = existingThemes.map((t) => t.name);

  for (const row of parsed.data) {
    const content = row.content?.trim();
    const channel = row.channel?.trim();
    if (!content || !channel) {
      failed++;
      continue;
    }
    try {
      const feedback = await prisma.feedback.create({
        data: {
          content,
          channel,
          customerLabel: row.customer_label || undefined,
          workspaceId: s.workspaceId
        }
      });
      await prisma.embedding.create({
        data: { feedbackId: feedback.id, vector: serializeVector(toVector(content)) }
      });
      const classification = await classifyFeedback(content, themeNames);
      await applyClassification(feedback.id, s.workspaceId, classification);
      imported++;
    } catch {
      failed++;
    }
  }

  return NextResponse.json({ imported, failed, totalRows: parsed.data.length });
}
