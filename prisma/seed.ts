// Seeds the database from data/profile.private.json if present, otherwise
// from data/profile.example.json. The private file is gitignored — your
// real profile lives there. Run `npm run profile:export` to refresh it
// from whatever you've edited in the dashboard.
//
// File format: contact details live under `profile`; the resume content lives
// in `resumeProfiles[]`, one entry per profile (e.g. Full Stack, Applied AI),
// each with its own summary, education, experience, projects and skills.
// Older single-profile files (top-level education/experience/projects/skills
// and profile.summaryBase) are still accepted and load as one "Master" profile.

import "dotenv/config";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "../src/generated/prisma/client.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, "..", "data");

type Bullet = { text: string; tags?: string[] };

type ProfileContent = {
  education: ProfileFileLegacy["education"];
  experience: ProfileFileLegacy["experience"];
  projects: ProfileFileLegacy["projects"];
  skills: ProfileFileLegacy["skills"];
};

type ResumeProfileEntry = ProfileContent & {
  name: string;
  description?: string | null;
  summary: string;
  isDefault?: boolean;
};

type ProfileFile = {
  profile: ProfileFileLegacy["profile"];
  resumeProfiles?: ResumeProfileEntry[];
} & Partial<ProfileContent>;

type ProfileFileLegacy = {
  profile: {
    fullName: string;
    phone?: string | null;
    email: string;
    city?: string | null;
    state?: string | null;
    country?: string | null;
    linkedinUrl?: string | null;
    portfolioUrl?: string | null;
    githubUrl?: string | null;
    websiteUrl?: string | null;
    summaryBase?: string;
    visaStatus?: string | null;
    targetArchetypes?: string[];
  };
  education: Array<{
    institution: string;
    location?: string | null;
    degree: string;
    startDate: string;
    endDate?: string | null;
    coursework?: string[];
    orderIndex?: number;
  }>;
  experience: Array<{
    company: string;
    title: string;
    location?: string | null;
    startDate: string;
    endDate?: string | null;
    bullets: Bullet[];
    orderIndex?: number;
  }>;
  projects: Array<{
    name: string;
    context?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    url?: string | null;
    isPersonal?: boolean;
    bullets: Bullet[];
    tags?: string[];
    orderIndex?: number;
  }>;
  skills: Array<{
    category: string;
    priority?: number;
    items: string[];
  }>;
};

const prisma = new PrismaClient();

async function loadProfileFile(): Promise<{ data: ProfileFile; source: string }> {
  const priv = path.join(dataDir, "profile.private.json");
  const example = path.join(dataDir, "profile.example.json");
  for (const candidate of [priv, example]) {
    try {
      const raw = await fs.readFile(candidate, "utf-8");
      const data = JSON.parse(raw) as ProfileFile;
      if (data && data.profile && (Array.isArray(data.resumeProfiles) || Array.isArray(data.experience))) {
        return { data, source: path.relative(path.resolve(__dirname, ".."), candidate) };
      }
    } catch {
      // try the next candidate
    }
  }
  throw new Error(
    "No usable profile JSON found. Copy data/profile.example.json to data/profile.private.json and edit it.",
  );
}

// Normalise either file format into a list of resume profiles.
function resumeProfilesFrom(data: ProfileFile): ResumeProfileEntry[] {
  if (Array.isArray(data.resumeProfiles) && data.resumeProfiles.length > 0) {
    return data.resumeProfiles;
  }
  return [
    {
      name: "Master",
      description: "Everything — the original single profile.",
      summary: data.profile.summaryBase || "",
      isDefault: true,
      education: data.education || [],
      experience: data.experience || [],
      projects: data.projects || [],
      skills: data.skills || [],
    },
  ];
}

async function seedResumeProfile(entry: ResumeProfileEntry, orderIndex: number, isDefault: boolean) {
  const rp = await prisma.resumeProfile.create({
    data: {
      name: entry.name,
      description: entry.description ?? null,
      summary: entry.summary || "",
      isDefault,
      orderIndex,
    },
  });
  const resumeProfileId = rp.id;

  for (let i = 0; i < (entry.education || []).length; i++) {
    const e = entry.education[i];
    await prisma.education.create({
      data: {
        resumeProfileId,
        institution: e.institution,
        location: e.location ?? null,
        degree: e.degree,
        startDate: e.startDate,
        endDate: e.endDate ?? null,
        coursework: e.coursework && e.coursework.length > 0 ? JSON.stringify(e.coursework) : null,
        orderIndex: typeof e.orderIndex === "number" ? e.orderIndex : i,
      },
    });
  }

  for (let i = 0; i < (entry.experience || []).length; i++) {
    const x = entry.experience[i];
    await prisma.experience.create({
      data: {
        resumeProfileId,
        company: x.company,
        title: x.title,
        location: x.location ?? null,
        startDate: x.startDate,
        endDate: x.endDate ?? null,
        bullets: JSON.stringify(x.bullets || []),
        orderIndex: typeof x.orderIndex === "number" ? x.orderIndex : i,
      },
    });
  }

  for (let i = 0; i < (entry.projects || []).length; i++) {
    const p = entry.projects[i];
    await prisma.project.create({
      data: {
        resumeProfileId,
        name: p.name,
        context: p.context ?? null,
        startDate: p.startDate ?? null,
        endDate: p.endDate ?? null,
        url: p.url ?? null,
        isPersonal: p.isPersonal ?? false,
        bullets: JSON.stringify(p.bullets || []),
        tags: JSON.stringify(p.tags || []),
        orderIndex: typeof p.orderIndex === "number" ? p.orderIndex : i,
      },
    });
  }

  for (const sk of entry.skills || []) {
    await prisma.skill.create({
      data: {
        resumeProfileId,
        category: sk.category,
        priority: typeof sk.priority === "number" ? sk.priority : 50,
        items: JSON.stringify(sk.items || []),
      },
    });
  }
}

async function main() {
  const { data, source } = await loadProfileFile();
  console.log(`Seeding from ${source}`);

  // Reset profile-side tables only. NEVER touch Job/Tailoring/Application
  // here — those are accumulated state from the user's workflow and would
  // be catastrophic to wipe on a re-seed. Deleting resume profiles only
  // clears the optional Job/Tailoring → ResumeProfile link (SET NULL), so
  // re-seeded threads fall back to the default profile.
  await prisma.skill.deleteMany();
  await prisma.education.deleteMany();
  await prisma.project.deleteMany();
  await prisma.experience.deleteMany();
  await prisma.resumeProfile.deleteMany();
  await prisma.profile.deleteMany();

  const resumeProfiles = resumeProfilesFrom(data);

  await prisma.profile.create({
    data: {
      fullName: data.profile.fullName,
      phone: data.profile.phone ?? null,
      email: data.profile.email,
      city: data.profile.city ?? null,
      state: data.profile.state ?? null,
      country: data.profile.country ?? null,
      linkedinUrl: data.profile.linkedinUrl ?? null,
      portfolioUrl: data.profile.portfolioUrl ?? null,
      githubUrl: data.profile.githubUrl ?? null,
      websiteUrl: data.profile.websiteUrl ?? null,
      summaryBase: data.profile.summaryBase ?? resumeProfiles[0]?.summary ?? "",
      visaStatus: data.profile.visaStatus ?? null,
      targetArchetypes: data.profile.targetArchetypes
        ? JSON.stringify(data.profile.targetArchetypes)
        : null,
    },
  });

  // Exactly one default: the first flagged one, else the first entry.
  const defaultIdx = Math.max(
    0,
    resumeProfiles.findIndex((r) => r.isDefault),
  );
  for (let i = 0; i < resumeProfiles.length; i++) {
    await seedResumeProfile(resumeProfiles[i], i, i === defaultIdx);
  }

  const counts = {
    profile: await prisma.profile.count(),
    resumeProfiles: await prisma.resumeProfile.count(),
    experience: await prisma.experience.count(),
    project: await prisma.project.count(),
    skill: await prisma.skill.count(),
    education: await prisma.education.count(),
  };
  console.log(JSON.stringify(counts, null, 2));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
