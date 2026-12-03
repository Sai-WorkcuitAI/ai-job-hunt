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
import { ResumeProfileBar } from "@/components/profile/ResumeProfileBar";
import { ResumeProfileHeader } from "@/components/profile/ResumeProfileHeader";
import { ResumeProfileProvider } from "@/components/profile/ResumeProfileContext";
import { getDefaultResumeProfileId } from "@/lib/profile";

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

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ p?: string }>;
}) {
  const { p } = await searchParams;
  const resumeProfiles = await prisma.resumeProfile.findMany({
    orderBy: [{ orderIndex: "asc" }, { id: "asc" }],
  });
  // ?p=<id> picks the profile; otherwise (or if it's stale) open the default.
  const requested = Number(p);
  const defaultId = await getDefaultResumeProfileId();
  const current =
    resumeProfiles.find((r) => r.id === requested) ??
    resumeProfiles.find((r) => r.id === defaultId) ??
    resumeProfiles[0] ??
    null;
  const where = { resumeProfileId: current?.id ?? -1 };

  const [profile, experience, projects, skills, education] = await Promise.all([
    prisma.profile.findFirst(),
    prisma.experience.findMany({ where, orderBy: { orderIndex: "asc" } }),
    prisma.project.findMany({ where, orderBy: { orderIndex: "asc" } }),
    prisma.skill.findMany({ where, orderBy: { priority: "desc" } }),
    prisma.education.findMany({ where, orderBy: { orderIndex: "asc" } }),
  ]);

  if (!profile || !current) {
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
          Each profile is its own source of truth for resume tailoring
        </span>
      </div>

      <ResumeProfileBar
        profiles={resumeProfiles.map((r) => ({ id: r.id, name: r.name, isDefault: r.isDefault }))}
        activeId={current.id}
      />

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
          visaStatus: profile.visaStatus,
        }}
      />

      {/* key resets the client components' local state when switching profiles. */}
      <ResumeProfileHeader
        key={`header-${current.id}`}
        profile={{
          id: current.id,
          name: current.name,
          description: current.description,
          summary: current.summary,
          isDefault: current.isDefault,
        }}
        canDelete={resumeProfiles.length > 1}
      />

      {/* Accordion cards: stacked on mobile, side-by-side on desktop. */}
      <ResumeProfileProvider id={current.id}>
        <div
          key={`sections-${current.id}`}
          className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-6 lg:items-start"
        >
          <ExperienceSection items={experienceRows} />
          <ProjectSection items={projectRows} />
          <SkillSection items={skillRows} />
          <EducationSection items={educationRows} />
        </div>
      </ResumeProfileProvider>

      <div className="pt-2 text-xs text-zinc-400">
        <a href="/jobs" className="hover:text-zinc-600 hover:underline">
          Advanced: ATS job pipeline →
        </a>
      </div>
    </div>
  );
}
