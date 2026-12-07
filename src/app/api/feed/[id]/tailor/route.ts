// Feed "Tailor" button: turns a fetched posting into a normal thread (manual
// Job + Saved Application) and starts resume tailoring, exactly like pasting
// the JD into New thread. Pressing it twice returns the same thread.

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { createThread } from "@/lib/threads/create";

export const maxDuration = 30;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Bad id" }, { status: 400 });

  // Optional profile chosen on the posting page; otherwise Tailor auto-picks.
  const body = (await req.json().catch(() => ({}))) as { resumeProfileId?: number | null };
  const fj = await prisma.feedJob.findUnique({ where: { id } });
  if (!fj) return NextResponse.json({ error: "Posting not found" }, { status: 404 });
  if (fj.jobId) return NextResponse.json({ ok: true, jobId: fj.jobId, logName: null, existing: true });

  // Claim it first so a double click can't create two threads.
  const claimed = await prisma.feedJob.updateMany({
    where: { id, jobId: null, status: { not: "tailoring" } },
    data: { status: "tailoring" },
  });
  if (claimed.count === 0) {
    return NextResponse.json({ error: "Already being tailored" }, { status: 409 });
  }

  const header = [
    fj.location ? `Location: ${fj.location}` : null,
    fj.employmentType ? `Type: ${fj.employmentType}` : null,
    fj.payText ? `Pay: ${fj.payText}` : null,
  ]
    .filter(Boolean)
    .join(" | ");

  const r = await createThread({
    jdText: header ? `${header}\n\n${fj.jdText}` : fj.jdText,
    role: fj.title,
    company: fj.company || "Unknown",
    url: fj.url,
    location: fj.location,
    resumeProfileId: body.resumeProfileId ?? undefined,
  });
  if (!r.ok) {
    await prisma.feedJob.update({ where: { id }, data: { status: fj.status } });
    return NextResponse.json({ error: r.error }, { status: r.status });
  }
  await prisma.feedJob.update({ where: { id }, data: { status: "tailored", jobId: r.jobId } });
  return NextResponse.json({ ok: true, jobId: r.jobId, logName: r.logName });
}
