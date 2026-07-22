import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession, forbidden } from "@/lib/session";
import { hasRole } from "@/lib/auth";
import { classifyFeedback } from "@/lib/ai";
import { serializeVector, toVector } from "@/lib/similarity";
import { applyClassification } from "@/lib/classification";

const CreateSchema = z.object({
  content: z.string().min(1),
  channel: z.string().min(1),
  customerLabel: z.string().optional()
});

export async function GET(req: Request) {
  const s = await requireSession();
  if ("error" in s) return s.error;

  const { searchParams } = new URL(req.url);
  const page = parseInt(searchParams.get("page") || "1");
  const pageSize = 20;
  const channel = searchParams.get("channel");
  const sentiment = searchParams.get("sentiment");
  const status = searchParams.get("status");
  const themeId = searchParams.get("themeId");
  const search = searchParams.get("search");

  const where: any = { workspaceId: s.workspaceId };
  if (channel) where.channel = channel;
  if (sentiment) where.sentiment = sentiment;
  if (status) where.status = status;
  if (search) where.content = { contains: search, mode: "insensitive" };
  if (themeId) where.themes = { some: { themeId } };

  const [items, total] = await Promise.all([
    prisma.feedback.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { themes: { include: { theme: true } } }
    }),
    prisma.feedback.count({ where })
  ]);

  return NextResponse.json({ items, total, page, pageSize });
}

export async function POST(req: Request) {
  const s = await requireSession();
  if ("error" in s) return s.error;
  if (!hasRole(s.role, "ANALYST")) return forbidden();

  const body = await req.json();
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const { content, channel, customerLabel } = parsed.data;

  const feedback = await prisma.feedback.create({
    data: { content, channel, customerLabel, workspaceId: s.workspaceId }
  });

  await prisma.embedding.create({
    data: { feedbackId: feedback.id, vector: serializeVector(toVector(content)) }
  });

  // Classify immediately (on-ingest, per spec AI1)
  const existingThemes = await prisma.theme.findMany({ where: { workspaceId: s.workspaceId } });
  const classification = await classifyFeedback(content, existingThemes.map((t) => t.name));

  await applyClassification(feedback.id, s.workspaceId, classification);

  return NextResponse.json({ id: feedback.id, classification });
}
