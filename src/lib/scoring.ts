// Scoring prompt + helpers. The scoring pass runs Sonnet against (compact
// profile + truncated JD) and returns a fit score + 1-line reason + archetype
// + H1B-sponsorship inference. Designed to be cheap: ~1.5K input tokens, ~80
// output tokens per job.

import { callClaude, extractJson } from "./llm.js";
import type { RenderInput } from "./latex.js";

export type ScoreResult = {
  score: number;          // 1.0 – 5.0, with 0.1 precision
  reason: string;         // one short sentence
  archetype: "ios" | "backend" | "fullstack" | "ai" | "other";
  sponsorsH1b: "yes" | "no" | "unknown";
};

function compactProfile(profile: RenderInput): string {
  const skillLine = profile.skills
    .slice(0, 4)
    .map((s) => `${s.category}: ${s.items.slice(0, 6).join(", ")}`)
    .join(" | ");
  const expLine = profile.experience
    .map((e) => `${e.title} @ ${e.company} (${e.startDate} – ${e.endDate || "Present"})`)
    .join("; ");
  const projLine = profile.projects.map((p) => p.name).join(", ");
  return [
    `Name: ${profile.name}`,
    `Summary: ${profile.summary}`,
    `Experience: ${expLine}`,
    `Projects: ${projLine}`,
    `Skills (top): ${skillLine}`,
  ].join("\n");
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max) + "...";
}

export function buildScoringPrompt(
  profile: RenderInput,
  job: { title: string; location: string | null; remote: boolean; jdText: string },
): string {
  return `You are screening a job posting for fit against a candidate's profile.

Return ONLY a JSON object on a single line, no prose, no markdown fences. Schema:
{"score": <number 1.0-5.0, one decimal>, "reason": "<one short sentence>", "archetype": "ios"|"backend"|"fullstack"|"ai"|"other", "sponsorsH1b": "yes"|"no"|"unknown"}

Scoring rubric (be discriminating; most jobs should land 2.5-3.5):
- 5.0: extremely strong direct fit; candidate has the exact stack, level, and visible interest area
- 4.0: clear fit with 1-2 stretch areas
- 3.0: plausible fit but generic — could apply but isn't an obvious win
- 2.0: significant gap in stack or seniority
- 1.0: wrong role family, wrong level, or hard exclusions (location, citizenship-only, etc.)

Inputs that should pull the score DOWN:
- "Senior" / "Staff" / "Lead" / "Principal" levels (candidate has 3+ yrs, mid-level — flag stretches)
- "US Citizenship required" / "Active clearance required" — score 1.0
- Non-US remote that excludes US candidates
- Job is for a domain the candidate has no exposure to (e.g., embedded firmware, game engines)

Inputs that should pull the score UP:
- Mobile (iOS) roles
- Full-stack roles with Node/Spring/Firebase
- Applied-AI / AI-engineering roles building LLM-powered features
- Multi-tenant SaaS, real-time systems

archetype: "ios" if iOS/Swift heavy; "ai" if LLM/AI engineering focus; "backend" if pure backend; "fullstack" if mixed FE+BE; "other" otherwise.

sponsorsH1b: infer from the JD. "no" if it explicitly says "no sponsorship", "must be authorized to work without sponsorship", "US citizen only". "yes" if it says "will sponsor", "visa support available", etc. "unknown" if silent.

=== CANDIDATE PROFILE ===
${compactProfile(profile)}

Visa: STEM OPT until Feb 2028, will need H1B sponsorship thereafter.

=== JOB POSTING ===
Title: ${job.title}
Location: ${job.location || "unspecified"}${job.remote ? " (remote-eligible)" : ""}

${truncate(job.jdText, 4000)}

=== RESPONSE (JSON only) ===`;
}

export async function scoreJob(
  profile: RenderInput,
  job: { title: string; location: string | null; remote: boolean; jdText: string },
): Promise<ScoreResult> {
  const prompt = buildScoringPrompt(profile, job);
  const raw = await callClaude(prompt, { model: "sonnet", timeoutMs: 90_000 });
  const parsed = extractJson<Partial<ScoreResult>>(raw);
  if (!parsed) {
    throw new Error(`Could not parse scoring response: ${raw.slice(0, 200)}`);
  }
  const score = Number(parsed.score);
  if (!Number.isFinite(score) || score < 1 || score > 5) {
    throw new Error(`Invalid score: ${parsed.score}`);
  }
  const archetype = ["ios", "backend", "fullstack", "ai", "other"].includes(
    parsed.archetype as string,
  )
    ? (parsed.archetype as ScoreResult["archetype"])
    : "other";
  const sponsorsH1b = ["yes", "no", "unknown"].includes(parsed.sponsorsH1b as string)
    ? (parsed.sponsorsH1b as ScoreResult["sponsorsH1b"])
    : "unknown";
  return {
    score,
    reason: String(parsed.reason || "").slice(0, 240),
    archetype,
    sponsorsH1b,
  };
}
