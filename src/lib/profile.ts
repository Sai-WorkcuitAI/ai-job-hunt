// Loads the user's profile from SQLite and shapes it into RenderInput for
// templates/cv-template.tex. This is the bridge between CRUD storage (Prisma
// rows with JSON-blob bullets) and the LaTeX renderer (typed structures).
//
// The tailoring pipeline reuses loadProfile() and then mutates the RenderInput
// (rewrites summary, reorders bullets/skills/projects) before passing it to
// renderTex().

import "dotenv/config";
import { PrismaClient } from "@/generated/prisma/client";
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

export async function loadProfile(): Promise<RenderInput> {
  const prisma = getPrisma();
  const profile = await prisma.profile.findFirst();
  if (!profile) {
    throw new Error("No profile row found. Run `npm run db:seed`.");
  }

  const experience = await prisma.experience.findMany({
    orderBy: { orderIndex: "asc" },
  });
  const projects = await prisma.project.findMany({
    orderBy: { orderIndex: "asc" },
  });
  const skills = await prisma.skill.findMany({
    orderBy: { priority: "desc" },
  });
  const education = await prisma.education.findMany({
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
    summary: profile.summaryBase,
    education: educationBlocks,
    experience: experienceBlocks,
    projects: projectBlocks,
    skills: skillBlocks,
  };
}

export async function disconnect() {
  if (_prisma) await _prisma.$disconnect();
}
