import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

const VALID = new Set([
  "new",
  "scored",
  "tailored",
  "interested",
  "applied",
  "declined",
  "interview",
]);

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const jobId = Number(id);
  if (!Number.isInteger(jobId)) return NextResponse.json({ error: "bad id" }, { status: 400 });

  const body = (await req.json()) as { status?: string };
  const status = body.status;
  if (!status || !VALID.has(status)) {
    return NextResponse.json({ error: "invalid status" }, { status: 400 });
  }

  const data: Record<string, unknown> = { status };
  if (status === "applied") {
    data.appliedAt = new Date();
  }

  const job = await prisma.job.update({
    where: { id: jobId },
    data,
  });

  // Mirror to Application row so we have a stable application history,
  // separate from the Job status field (which is the current state machine).
  if (status === "applied") {
    await prisma.application.upsert({
      where: { jobId: jobId },
      create: { jobId, channel: "manual" },
      update: { appliedAt: new Date(), channel: "manual" },
    });
  }

  return NextResponse.json({ ok: true, status: job.status });
}
