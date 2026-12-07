// Creates a "thread": a manual Job (source = "manual") plus its Application
// row (status "Saved"), then kicks off resume tailoring in the background.
// Shared by POST /api/threads (pasted JD) and the Feed's Tailor button.

import { prisma } from "@/lib/db";
import { spawnTailoring } from "@/lib/tailoring/spawn";
import { recommendResumeProfile, resolveResumeProfileId } from "@/lib/profile";
import { parseJobSkillRequirements } from "@/lib/profile-match";

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 60);
}

export type CreateThreadInput = {
  jdText: string;
  role: string;
  company: string;
  url?: string;
  location?: string | null;
  // An explicit choice overrides automatic profile matching.
  resumeProfileId?: number | null;
  requirements?: unknown;
};

export type CreateThreadResult =
  | { ok: true; jobId: number; logName: string | null }
  | { ok: false; error: string; status: number };

export async function createThread(input: CreateThreadInput): Promise<CreateThreadResult> {
  const jdText = (input.jdText || "").trim();
  const role = (input.role || "").trim() || "Untitled role";
  const companyName = (input.company || "").trim() || "Unknown";
  const url = (input.url || "").trim();
  const location = (input.location || "").trim() || null;

  if (jdText.length < 20) {
    return { ok: false, error: "Job description is required.", status: 400 };
  }

  let resumeProfileId: number | null = null;
  if (input.resumeProfileId !== null && input.resumeProfileId !== undefined) {
    resumeProfileId = await resolveResumeProfileId(input.resumeProfileId);
    if (!resumeProfileId) {
      return { ok: false, error: "That resume profile no longer exists.", status: 400 };
    }
  } else {
    const match = await recommendResumeProfile({
      title: role,
      jdText,
      requirements: parseJobSkillRequirements(input.requirements),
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

  return { ok: true, jobId: job.id, logName };
}
