// Creates a new "thread" from a pasted JD; see src/lib/threads/create.ts.
// Returns the new job id + the tailoring log name so the client can redirect
// to the thread page and poll progress.

import { NextResponse } from "next/server";
import { createThread } from "@/lib/threads/create";

export const maxDuration = 30;

type Body = {
  jdText?: string;
  company?: string;
  role?: string;
  url?: string;
  location?: string;
  // An explicit choice overrides automatic profile matching.
  resumeProfileId?: number | null;
  requirements?: unknown;
};

export async function POST(req: Request) {
  const body = (await req.json()) as Body;
  const r = await createThread({
    jdText: body.jdText || "",
    role: body.role || "",
    company: body.company || "",
    url: body.url,
    location: body.location,
    resumeProfileId: body.resumeProfileId,
    requirements: body.requirements,
  });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json({ ok: true, jobId: r.jobId, logName: r.logName });
}
