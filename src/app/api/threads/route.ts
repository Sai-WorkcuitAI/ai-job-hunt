// Creates a new "thread": a manual Job (source = "manual") plus its Application
// row (status "Saved"), then kicks off resume tailoring in the background.
// Returns the new job id + the tailoring log name so the client can redirect
// to the thread page and poll progress.

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { spawnTailoring } from "@/lib/tailoring/spawn";
import { recommendResumeProfile, resolveResumeProfileId } from "@/lib/profile";
import { parseJobSkillRequirements } from "@/lib/profile-match";

export const maxDuration = 30;

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 60);
}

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
  const jdText = (body.jdText || "").trim();
  const role = (body.role || "").trim() || "Untitled role";
  const companyName = (body.company || "").trim() || "Unknown";
  const url = (body.url || "").trim();
  const location = (body.location || "").trim() || null;

  if (jdText.length < 20) {
    return NextResponse.json({ error: "Job description is required." }, { status: 400 });
  }

  let resumeProfileId: number | null = null;
  if (body.resumeProfileId !== null && body.resumeProfileId !== undefined) {
    resumeProfileId = await resolveResumeProfileId(body.resumeProfileId);
    if (!resumeProfileId) {
      return NextResponse.json({ error: "That resume profile no longer exists." }, { status: 400 });
    }
  } else {
    const match = await recommendResumeProfile({
      title: role,
      jdText,
      requirements: parseJobSkillRequirements(body.requirements),
    });
    resumeProfileId = match?.id ?? null;
  }

  // Reuse a Company row by name; create one (marked manual) if it's new.
  const company = await prisma.company.upsert({
    where: { name: companyName },
    update: {},
    create: {
      name: companyName,
      atsProvider: "manual",
      atsSlug: slugify(companyName) || "manual",
      sponsorsH1b: "unknown",
      enabled: false,
    },
  });

  // externalId must be unique per (companyId, externalId). Manual threads have
  // no ATS id, so synthesize a stable-unique one.
  const externalId = `manual-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

  const job = await prisma.job.create({
    data: {
      companyId: company.id,
      externalId,
      title: role,
      location,
      url,
      jdText,
      source: "manual",
      status: "new",
      resumeProfileId,
      application: { create: { status: "Saved", channel: "manual" } },
    },
  });

  let logName: string | null = null;
  try {
    ({ logName } = await spawnTailoring(job.id));
  } catch {
    // Job is still created; the thread page offers a manual "Generate" retry.
    logName = null;
  }

  return NextResponse.json({ ok: true, jobId: job.id, logName });
}
