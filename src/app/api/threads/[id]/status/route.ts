// Updates the thread's lifecycle status, stored on Application.status.
// Valid values match the Threads UI selector.

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { sanitizeStatus } from "@/lib/thread-status";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const jobId = Number(id);
  if (!Number.isInteger(jobId)) return NextResponse.json({ error: "bad id" }, { status: 400 });

  const body = (await req.json()) as { status?: string };
  // Accept built-in statuses or any short custom label (e.g. "Pending Assessment").
  const status = sanitizeStatus(body.status || "");
  if (!status) {
    return NextResponse.json(
      { error: "Status must be 1–40 characters." },
      { status: 400 },
    );
  }

  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (!job) return NextResponse.json({ error: "thread not found" }, { status: 404 });

  // Application row holds the thread status.
  const app = await prisma.application.upsert({
    where: { jobId },
    create: {
      jobId,
      status,
      channel: "manual",
      ...(status === "Applied" ? { appliedAt: new Date() } : {}),
    },
    // Stamp appliedAt when the thread first moves to Applied, so the "today's
    // applications" metric reflects when you actually applied (not when the
    // thread was created).
    update: { status, ...(status === "Applied" ? { appliedAt: new Date() } : {}) },
  });

  return NextResponse.json({ ok: true, status: app.status });
}
