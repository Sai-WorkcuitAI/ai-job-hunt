// Dismiss a feed posting, or bring a dismissed one back.

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Bad id" }, { status: 400 });
  const body = (await req.json().catch(() => ({}))) as { status?: string };
  if (body.status !== "new" && body.status !== "dismissed") {
    return NextResponse.json({ error: "status must be new or dismissed" }, { status: 400 });
  }
  // Tailored postings stay tailored; they're linked to a thread.
  const r = await prisma.feedJob.updateMany({
    where: { id, status: { in: ["new", "dismissed"] } },
    data: { status: body.status },
  });
  if (r.count === 0) return NextResponse.json({ error: "Not found or already tailored" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
