import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireSession, forbidden } from "@/lib/session";
import { hasRole } from "@/lib/auth";

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const s = await requireSession();
  if ("error" in s) return s.error;
  if (!hasRole(s.role, "ANALYST")) return forbidden();

  const { status } = await req.json();
  if (!["NEW", "REVIEWED", "ACTIONED"].includes(status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  const item = await prisma.feedback.findFirst({ where: { id: params.id, workspaceId: s.workspaceId } });
  if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await prisma.feedback.update({ where: { id: params.id }, data: { status } });
  return NextResponse.json({ ok: true });
}
