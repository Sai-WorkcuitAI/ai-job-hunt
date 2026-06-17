// Re-runs the tailoring pipeline for an existing thread in the background.
// Same mechanism as creation; returns the new log name to poll.

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { spawnTailoring } from "@/lib/tailoring/spawn";

export const maxDuration = 30;

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const jobId = Number(id);
  if (!Number.isInteger(jobId)) return NextResponse.json({ error: "bad id" }, { status: 400 });

  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (!job) return NextResponse.json({ error: "thread not found" }, { status: 404 });

  const { logName } = await spawnTailoring(jobId);
  return NextResponse.json({ ok: true, logName });
}
