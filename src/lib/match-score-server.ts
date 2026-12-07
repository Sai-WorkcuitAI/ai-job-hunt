// Server-side helpers for match scores: load each resume profile's text once,
// and read a thread's generated resume from disk.

import { promises as fs } from "node:fs";
import { loadProfile, listResumeProfiles, recommendResumeProfile } from "./profile";
import { jdKeywords, renderInputText, scoreAgainst, texToText, type MatchScore } from "./match-score";

export type ProfileText = { id: number; name: string; isDefault: boolean; text: string; skills: string[] };

export async function loadProfileTexts(): Promise<ProfileText[]> {
  const profiles = await listResumeProfiles();
  return Promise.all(
    profiles.map(async (p) => {
      const r = await loadProfile(p.id);
      return {
        id: p.id,
        name: p.name,
        isDefault: p.isDefault,
        text: renderInputText(r),
        skills: r.skills.flatMap((s) => s.items),
      };
    }),
  );
}

export type ProfileScore = { id: number; name: string; isDefault: boolean; match: MatchScore | null };

export function scoreProfiles(profiles: ProfileText[], title: string, jdText: string): ProfileScore[] {
  const keywords = jdKeywords(title, jdText, profiles.flatMap((p) => p.skills));
  return profiles.map((p) => ({ id: p.id, name: p.name, isDefault: p.isDefault, match: scoreAgainst(keywords, p.text) }));
}

// Each profile's score plus the profile Tailor would pick on its own.
export async function profileScoresForJob(title: string, jdText: string) {
  const [profiles, pick] = await Promise.all([loadProfileTexts(), recommendResumeProfile({ title, jdText })]);
  return { scores: scoreProfiles(profiles, title, jdText), autoPickId: pick?.id ?? null };
}

// Score of the generated resume, and of the profile it was built from.
export async function tailoredScore(job: {
  title: string;
  jdText: string;
  texPath: string | null;
  resumeProfileId: number | null;
}): Promise<{ resume: MatchScore | null; profile: MatchScore | null } | null> {
  if (!job.texPath) return null;
  let tex: string;
  try {
    tex = await fs.readFile(job.texPath, "utf8");
  } catch {
    return null;
  }
  const profiles = await loadProfileTexts();
  const keywords = jdKeywords(job.title, job.jdText, profiles.flatMap((p) => p.skills));
  const base = profiles.find((p) => p.id === job.resumeProfileId);
  return {
    resume: scoreAgainst(keywords, texToText(tex)),
    profile: base ? scoreAgainst(keywords, base.text) : null,
  };
}
