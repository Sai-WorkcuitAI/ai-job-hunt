// Loads the user's profile from SQLite and shapes it into RenderInput for
// templates/cv-template.tex. This is the bridge between CRUD storage (Prisma
// rows with JSON-blob bullets) and the LaTeX renderer (typed structures).
//
// The tailoring pipeline reuses loadProfile() and then mutates the RenderInput
// (rewrites summary, reorders bullets/skills/projects) before passing it to
// renderTex().
//
// Multiple resume profiles: contact details come from the singleton Profile
// row; summary, experience, projects, skills and education come from one
// ResumeProfile (e.g. "Full Stack", "Applied AI"). Callers pass the id of the
// profile to use; null/undefined means the default profile.

import "dotenv/config";
import { PrismaClient } from "@/generated/prisma/client";
import { matchResumeProfile, type JobSkillRequirements } from "./profile-match.js";
import type {
  Bullet,
  ContactLink,
  EducationBlock,
  ExperienceBlock,
  ProjectBlock,
  RenderInput,
  SkillBlock,
} from "./latex.js";

let _prisma: PrismaClient | null = null;
const internalDraftContext = { contains: "internal design draft" };
function getPrisma(): PrismaClient {
  if (!_prisma) _prisma = new PrismaClient();
  return _prisma;
}

function parseBullets(json: string): Bullet[] {
  try {
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((b) =>
        typeof b === "string"
          ? { text: b, tags: [] }
          : { text: String(b.text || ""), tags: Array.isArray(b.tags) ? b.tags : [] },
      )
      .filter((b) => b.text.length > 0);
  } catch {
    return [];
  }
}

function parseStringArray(json: string | null | undefined): string[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export type ResumeProfileSummary = {
  id: number;
  name: string;
  description: string | null;
  isDefault: boolean;
};

// All resume profiles, in display order (default first among equal order).
export async function listResumeProfiles(): Promise<ResumeProfileSummary[]> {
  const rows = await getPrisma().resumeProfile.findMany({
    orderBy: [{ orderIndex: "asc" }, { id: "asc" }],
    select: { id: true, name: true, description: true, isDefault: true },
  });
  return rows;
}

export async function recommendResumeProfile(job: {
  title: string;
  jdText: string;
  requirements?: JobSkillRequirements;
}) {
  const profiles = await getPrisma().resumeProfile.findMany({
    orderBy: [{ orderIndex: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      description: true,
      isDefault: true,
      skills: { select: { items: true } },
      projects: {
        where: { context: internalDraftContext },
        select: { bullets: true },
      },
    },
  });
  return matchResumeProfile(profiles.map(({ skills, projects, ...profile }) => ({
    ...profile,
    skills: skills.flatMap(({ items }) => parseStringArray(items)),
    draftText: projects.flatMap(({ bullets }) => parseBullets(bullets).map(({ text }) => text)).join("\n"),
  })), job);
}

// The default resume profile's id: the one flagged isDefault, else the first.
export async function getDefaultResumeProfileId(): Promise<number | null> {
  const prisma = getPrisma();
  const flagged = await prisma.resumeProfile.findFirst({
    where: { isDefault: true },
    orderBy: { id: "asc" },
    select: { id: true },
  });
  if (flagged) return flagged.id;
  const first = await prisma.resumeProfile.findFirst({
    orderBy: [{ orderIndex: "asc" }, { id: "asc" }],
    select: { id: true },
  });
  return first?.id ?? null;
}

// Turns a client-supplied id into a real ResumeProfile id.
//   null/undefined/""  → the default profile
//   a valid existing id → that id
//   anything else       → null (caller should 400)
export async function resolveResumeProfileId(raw: unknown): Promise<number | null> {
  if (raw === null || raw === undefined || raw === "") {
    return getDefaultResumeProfileId();
  }
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) return null;
  const row = await getPrisma().resumeProfile.findUnique({
    where: { id },
    select: { id: true },
  });
  return row?.id ?? null;
}

export async function loadProfile(resumeProfileId?: number | null): Promise<RenderInput> {
  const prisma = getPrisma();
  const profile = await prisma.profile.findFirst();
  if (!profile) {
    throw new Error("No profile row found. Run `npm run db:seed`.");
  }

  const rpId = resumeProfileId ?? (await getDefaultResumeProfileId());
  const resumeProfile = rpId
    ? await prisma.resumeProfile.findUnique({ where: { id: rpId } })
    : null;
  if (!resumeProfile) {
    throw new Error(
      resumeProfileId
        ? `Resume profile ${resumeProfileId} not found.`
        : "No resume profile found. Create one on /profile or run `npm run db:seed`.",
    );
  }
  const where = { resumeProfileId: resumeProfile.id };

  const experience = await prisma.experience.findMany({
    where,
    orderBy: { orderIndex: "asc" },
  });
  const projects = await prisma.project.findMany({
    where: { ...where, OR: [{ context: null }, { NOT: { context: internalDraftContext } }] },
    orderBy: { orderIndex: "asc" },
  });
  const skills = await prisma.skill.findMany({
    where,
    orderBy: { priority: "desc" },
  });
  const education = await prisma.education.findMany({
    where,
    orderBy: { orderIndex: "asc" },
  });

  const links: ContactLink[] = [];
  if (profile.linkedinUrl) links.push({ url: profile.linkedinUrl, display: "LinkedIn" });
  if (profile.portfolioUrl) links.push({ url: profile.portfolioUrl, display: "Portfolio" });
  if (profile.githubUrl) links.push({ url: profile.githubUrl, display: "GitHub" });

  const educationBlocks: EducationBlock[] = education.map((e) => ({
    institution: e.institution,
    location: e.location,
    degree: e.degree,
    startDate: e.startDate,
    endDate: e.endDate,
    coursework: parseStringArray(e.coursework),
  }));

  const experienceBlocks: ExperienceBlock[] = experience.map((x) => ({
    company: x.company,
    title: x.title,
    location: x.location,
    startDate: x.startDate,
    endDate: x.endDate,
    bullets: parseBullets(x.bullets),
  }));

  const projectBlocks: ProjectBlock[] = projects.map((p) => ({
    name: p.name,
    context: p.context,
    startDate: p.startDate,
    endDate: p.endDate,
    bullets: parseBullets(p.bullets),
    url: p.url,
  }));

  const skillBlocks: SkillBlock[] = skills.map((s) => ({
    category: s.category,
    items: parseStringArray(s.items),
  }));

  return {
    name: profile.fullName,
    phone: profile.phone,
    email: profile.email,
    city: profile.city,
    state: profile.state,
    links,
    summary: resumeProfile.summary,
    education: educationBlocks,
    experience: experienceBlocks,
    projects: projectBlocks,
    skills: skillBlocks,
  };
}

export async function disconnect() {
  if (_prisma) await _prisma.$disconnect();
}
