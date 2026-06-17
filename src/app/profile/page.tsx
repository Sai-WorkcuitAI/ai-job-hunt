import { prisma } from "@/lib/db";
import { ProfileBasicsSection } from "@/components/profile/ProfileBasicsSection";
import {
  ExperienceSection,
  type ExperienceRow,
} from "@/components/profile/ExperienceSection";
import { ProjectSection, type ProjectRow } from "@/components/profile/ProjectSection";
import { SkillSection, type SkillRow } from "@/components/profile/SkillSection";
import {
  EducationSection,
  type EducationRow,
} from "@/components/profile/EducationSection";
import type { Bullet } from "@/components/profile/BulletList";

// CRUD page — always render fresh so edits show up immediately.
export const dynamic = "force-dynamic";

function parseBullets(s: string | null | undefined): Bullet[] {
  if (!s) return [];
  try {
    const v = JSON.parse(s);
    if (!Array.isArray(v)) return [];
    return v
      .map((x) => ({
        text: String(x?.text || ""),
        tags: Array.isArray(x?.tags) ? x.tags.map(String) : [],
      }))
      .filter((b) => b.text.length > 0);
  } catch {
    return [];
  }
}

function parseStringArray(s: string | null | undefined): string[] {
  if (!s) return [];
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}

export default async function ProfilePage() {
  const [profile, experience, projects, skills, education] = await Promise.all([
    prisma.profile.findFirst(),
    prisma.experience.findMany({ orderBy: { orderIndex: "asc" } }),
    prisma.project.findMany({ orderBy: { orderIndex: "asc" } }),
    prisma.skill.findMany({ orderBy: { priority: "desc" } }),
    prisma.education.findMany({ orderBy: { orderIndex: "asc" } }),
  ]);

  if (!profile) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-12">
        <p>
          No profile found. Run{" "}
          <code className="bg-zinc-100 px-1.5 py-0.5 rounded">npm run db:seed</code>.
        </p>
      </div>
    );
  }

  const experienceRows: ExperienceRow[] = experience.map((e) => ({
    id: e.id,
    company: e.company,
    title: e.title,
    location: e.location,
    startDate: e.startDate,
    endDate: e.endDate,
    bullets: parseBullets(e.bullets),
    orderIndex: e.orderIndex,
  }));

  const projectRows: ProjectRow[] = projects.map((p) => ({
    id: p.id,
    name: p.name,
    context: p.context,
    startDate: p.startDate,
    endDate: p.endDate,
    url: p.url,
    isPersonal: p.isPersonal,
    bullets: parseBullets(p.bullets),
    tags: parseStringArray(p.tags),
    orderIndex: p.orderIndex,
  }));

  const skillRows: SkillRow[] = skills.map((s) => ({
    id: s.id,
    category: s.category,
    items: parseStringArray(s.items),
    priority: s.priority,
  }));

  const educationRows: EducationRow[] = education.map((e) => ({
    id: e.id,
    institution: e.institution,
    location: e.location,
    degree: e.degree,
    startDate: e.startDate,
    endDate: e.endDate,
    coursework: parseStringArray(e.coursework),
    orderIndex: e.orderIndex,
  }));

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-6 space-y-4 sm:space-y-6">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">Profile</h1>
        <span className="hidden sm:block text-xs text-zinc-500">
          Source of truth for resume tailoring — edits flow into every future PDF
        </span>
      </div>

      <ProfileBasicsSection
        profile={{
          id: profile.id,
          fullName: profile.fullName,
          phone: profile.phone,
          email: profile.email,
          city: profile.city,
          state: profile.state,
          linkedinUrl: profile.linkedinUrl,
          githubUrl: profile.githubUrl,
          portfolioUrl: profile.portfolioUrl,
          summaryBase: profile.summaryBase,
          visaStatus: profile.visaStatus,
        }}
      />

      {/* Accordion cards: stacked on mobile, side-by-side on desktop. */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-6 lg:items-start">
        <ExperienceSection items={experienceRows} />
        <ProjectSection items={projectRows} />
        <SkillSection items={skillRows} />
        <EducationSection items={educationRows} />
      </div>

      <div className="pt-2 text-xs text-zinc-400">
        <a href="/jobs" className="hover:text-zinc-600 hover:underline">
          Advanced: ATS job pipeline →
        </a>
      </div>
    </div>
  );
}
