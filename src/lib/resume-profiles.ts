// Server-side helpers for managing resume profiles (create / duplicate /
// set default / delete). Used by the /api/resume-profiles routes.

import { prisma } from "@/lib/db";

// Copy every experience, project, skill and education row of `sourceId` into
// `targetId`. Used by "Duplicate profile" so a new profile can start as a copy
// and then be trimmed down, instead of being typed in from scratch.
async function copyContent(sourceId: number, targetId: number) {
  const [experiences, projects, skills, educations] = await Promise.all([
    prisma.experience.findMany({ where: { resumeProfileId: sourceId } }),
    prisma.project.findMany({ where: { resumeProfileId: sourceId } }),
    prisma.skill.findMany({ where: { resumeProfileId: sourceId } }),
    prisma.education.findMany({ where: { resumeProfileId: sourceId } }),
  ]);
  const strip = <T extends { id: number; createdAt: Date; updatedAt: Date; resumeProfileId: number }>(
    row: T,
  ) => {
    const { id: _id, createdAt: _c, updatedAt: _u, resumeProfileId: _r, ...rest } = row;
    void _id;
    void _c;
    void _u;
    void _r;
    return { ...rest, resumeProfileId: targetId };
  };
  await prisma.$transaction([
    prisma.experience.createMany({ data: experiences.map(strip) }),
    prisma.project.createMany({ data: projects.map(strip) }),
    prisma.skill.createMany({ data: skills.map(strip) }),
    prisma.education.createMany({ data: educations.map(strip) }),
  ]);
}

export async function createResumeProfile(input: {
  name: string;
  description?: string | null;
  summary?: string;
  copyFromId?: number | null;
}) {
  const source = input.copyFromId
    ? await prisma.resumeProfile.findUnique({ where: { id: input.copyFromId } })
    : null;
  if (input.copyFromId && !source) throw new Error("profile to copy from not found");

  const [count, maxOrder] = await Promise.all([
    prisma.resumeProfile.count(),
    prisma.resumeProfile.aggregate({ _max: { orderIndex: true } }),
  ]);
  const created = await prisma.resumeProfile.create({
    data: {
      name: input.name,
      description: input.description ?? null,
      summary: input.summary ?? source?.summary ?? "",
      isDefault: count === 0,
      orderIndex: (maxOrder._max.orderIndex ?? -1) + 1,
    },
  });
  if (source) await copyContent(source.id, created.id);
  return created;
}

export async function setDefaultResumeProfile(id: number) {
  await prisma.$transaction([
    prisma.resumeProfile.updateMany({ where: { isDefault: true }, data: { isDefault: false } }),
    prisma.resumeProfile.update({ where: { id }, data: { isDefault: true } }),
  ]);
}

// Deletes a profile and (via cascade) its experience/projects/skills/education.
// Refuses to delete the last profile. If the default is deleted, the first
// remaining profile becomes the default.
export async function deleteResumeProfile(id: number): Promise<{ ok: true } | { ok: false; error: string }> {
  const total = await prisma.resumeProfile.count();
  if (total <= 1) return { ok: false, error: "You need at least one profile." };
  const row = await prisma.resumeProfile.findUnique({ where: { id } });
  if (!row) return { ok: false, error: "profile not found" };
  await prisma.resumeProfile.delete({ where: { id } });
  if (row.isDefault) {
    const next = await prisma.resumeProfile.findFirst({
      orderBy: [{ orderIndex: "asc" }, { id: "asc" }],
    });
    if (next) await setDefaultResumeProfile(next.id);
  }
  return { ok: true };
}
