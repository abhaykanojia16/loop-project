import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { NextResponse } from "next/server";

export async function requireSession() {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  const user = session.user as any;
  return { user, workspaceId: user.workspaceId as string, role: user.role as string };
}

export function forbidden() {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}
