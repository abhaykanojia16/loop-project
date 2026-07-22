import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";

const SignupSchema = z.object({
  workspaceName: z.string().min(2),
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(6)
});

export async function POST(req: Request) {
  const body = await req.json();
  const parsed = SignupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const { workspaceName, name, email, password } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json({ error: "Email already in use" }, { status: 409 });
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const workspace = await prisma.workspace.create({
    data: {
      name: workspaceName,
      users: {
        create: { name, email, passwordHash, role: "ADMIN" }
      }
    }
  });

  return NextResponse.json({ ok: true, workspaceId: workspace.id });
}
