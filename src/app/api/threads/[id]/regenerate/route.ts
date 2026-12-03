// Re-runs the tailoring pipeline for an existing thread in the background.
// Same mechanism as creation; returns the new log name to poll.
// Optional body { resumeProfileId } switches the thread to that profile first
// (null = go back to the default profile).

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { spawnTailoring } from "@/lib/tailoring/spawn";
import { resolveResumeProfileId } from "@/lib/profile";

export const maxDuration = 30;

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const jobId = Number(id);
  if (!Number.isInteger(jobId)) return NextResponse.json({ error: "bad id" }, { status: 400 });

  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (!job) return NextResponse.json({ error: "thread not found" }, { status: 404 });

  const body = (await req.json().catch(() => ({}))) as { resumeProfileId?: number | null };
  if ("resumeProfileId" in body) {
    let resumeProfileId: number | null = null;
    if (body.resumeProfileId !== null && body.resumeProfileId !== undefined) {
      resumeProfileId = await resolveResumeProfileId(body.resumeProfileId);
      if (!resumeProfileId) {
        return NextResponse.json({ error: "That resume profile no longer exists." }, { status: 400 });
      }
    }
    await prisma.job.update({ where: { id: jobId }, data: { resumeProfileId } });
  }

  const { logName } = await spawnTailoring(jobId);
  return NextResponse.json({ ok: true, logName });
}
