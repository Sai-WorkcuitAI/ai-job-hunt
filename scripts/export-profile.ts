// Dumps the contact profile plus every resume profile (each with its own
// summary, experience, projects, skills and education) from the SQLite DB
// into data/profile.private.json. Gitignored, used by
// prisma/seed.ts on future re-seeds (and the public example file is kept
// in sync structurally).
//
// Run: npm run profile:export

import "dotenv/config";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "../src/generated/prisma/client.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.resolve(__dirname, "..", "data", "profile.private.json");

const prisma = new PrismaClient();

function parseJsonArray<T>(s: string | null | undefined): T[] {
  if (!s) return [];
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? (v as T[]) : [];
  } catch {
    return [];
  }
}

async function main() {
  const profile = await prisma.profile.findFirst();
  if (!profile) {
    console.error("No profile in DB.");
    process.exit(1);
  }
  const resumeProfiles = await prisma.resumeProfile.findMany({
    orderBy: [{ orderIndex: "asc" }, { id: "asc" }],
    include: {
      experiences: { orderBy: { orderIndex: "asc" } },
      projects: { orderBy: { orderIndex: "asc" } },
      skills: { orderBy: { priority: "desc" } },
      educations: { orderBy: { orderIndex: "asc" } },
    },
  });

  const dump = {
    profile: {
      fullName: profile.fullName,
      phone: profile.phone,
      email: profile.email,
      city: profile.city,
      state: profile.state,
      country: profile.country,
      linkedinUrl: profile.linkedinUrl,
      portfolioUrl: profile.portfolioUrl,
      githubUrl: profile.githubUrl,
      websiteUrl: profile.websiteUrl,
      visaStatus: profile.visaStatus,
      targetArchetypes: parseJsonArray<string>(profile.targetArchetypes),
    },
    resumeProfiles: resumeProfiles.map((rp) => ({
      name: rp.name,
      description: rp.description,
      summary: rp.summary,
      isDefault: rp.isDefault,
      education: rp.educations.map((e) => ({
        institution: e.institution,
        location: e.location,
        degree: e.degree,
        startDate: e.startDate,
        endDate: e.endDate,
        coursework: parseJsonArray<string>(e.coursework),
        orderIndex: e.orderIndex,
      })),
      experience: rp.experiences.map((x) => ({
        company: x.company,
        title: x.title,
        location: x.location,
        startDate: x.startDate,
        endDate: x.endDate,
        orderIndex: x.orderIndex,
        bullets: parseJsonArray<{ text: string; tags?: string[] }>(x.bullets),
      })),
      projects: rp.projects.map((p) => ({
        name: p.name,
        context: p.context,
        startDate: p.startDate,
        endDate: p.endDate,
        url: p.url,
        isPersonal: p.isPersonal,
        orderIndex: p.orderIndex,
        tags: parseJsonArray<string>(p.tags),
        bullets: parseJsonArray<{ text: string; tags?: string[] }>(p.bullets),
      })),
      skills: rp.skills.map((sk) => ({
        category: sk.category,
        priority: sk.priority,
        items: parseJsonArray<string>(sk.items),
      })),
    })),
  };

  await fs.writeFile(outPath, JSON.stringify(dump, null, 2) + "\n", "utf-8");
  console.log(
    `Wrote ${outPath}\n` +
      dump.resumeProfiles
        .map(
          (rp) =>
            `  [${rp.name}] experience=${rp.experience.length}  projects=${rp.projects.length}  skills=${rp.skills.length}  education=${rp.education.length}`,
        )
        .join("\n"),
  );
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
