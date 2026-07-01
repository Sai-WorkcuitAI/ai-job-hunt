// Tailoring prompt + output schema.
// Goal: take the user's full profile + a single JD and return a structured
// JSON edit set that the apply-step turns into LaTeX. The model never writes
// LaTeX directly — that's deterministic in code so escaping and structure
// stay reliable.
//
// Subset selection model (v2):
//   - Each Workcuit-style experience can hold 20+ candidate bullets in the
//     profile master list. The final resume should show 5-7 bullets per role.
//   - The model returns a per-experience `bullets` array of operations:
//       use     : copy original bullet N verbatim
//       rewrite : original N with rephrased text (still grounded in N's truth)
//       merge   : combine 2-3 originals into one bullet (still grounded in
//                 the union of their truths)
//   - Each original index can appear in at most one op. Used to drop the
//     ones that don't help this JD and to compress related ones together.
//
// Hard ethical rule (from career-ops): NEVER invent skills the candidate
// doesn't have. Only reformulate or merge existing experience using JD
// vocabulary.

import type { RenderInput } from "../latex.js";

export type TailoringOutput = {
  jdSummary: string[]; // 3-5 short bullets summarizing the role
  summary: string; // rewritten Summary paragraph (≤4 sentences)
  selectedProjectIndexes: number[]; // indexes into profile.projects[]
  skillReorder: number[]; // indexes into profile.skills[]
  experienceEdits: ExperienceEdit[];
  keywordCoverage: number; // 0-1, the model's own estimate of JD keyword coverage
  rationale: string; // markdown — what was changed and why
};

export type ExperienceEdit = {
  experienceIndex: number; // index into profile.experience[]
  bullets: BulletOp[]; // 5-7 ops; each original may appear in at most one op
};

export type BulletOp =
  | { kind: "use"; index: number }
  | { kind: "rewrite"; index: number; text: string; reason?: string }
  | { kind: "merge"; sourceIndexes: number[]; text: string; reason?: string };

function profileForPrompt(profile: RenderInput): string {
  const lines: string[] = [];
  lines.push("=== CANDIDATE PROFILE ===");
  lines.push(`Name: ${profile.name}`);
  lines.push(`Base summary: ${profile.summary}`);
  lines.push("");
  lines.push("Experience (indexed):");
  profile.experience.forEach((e, i) => {
    lines.push(
      `  [${i}] ${e.title} @ ${e.company} (${e.startDate} – ${e.endDate || "Present"}) — ${e.location || "n/a"}`,
    );
    e.bullets.forEach((b, j) => lines.push(`      bullet[${j}]: ${b.text}`));
  });
  lines.push("");
  lines.push("Projects (indexed):");
  profile.projects.forEach((p, i) => {
    lines.push(`  [${i}] ${p.name} — ${p.context || ""}`);
    p.bullets.forEach((b, j) => lines.push(`      bullet[${j}]: ${b.text}`));
  });
  lines.push("");
  lines.push("Skills (indexed, ordered by current priority):");
  profile.skills.forEach((s, i) => {
    lines.push(`  [${i}] ${s.category}: ${s.items.join(", ")}`);
  });
  lines.push("");
  lines.push("Education:");
  profile.education.forEach((e) => {
    lines.push(`  ${e.degree} @ ${e.institution} (${e.startDate} – ${e.endDate || "Present"})`);
  });
  return lines.join("\n");
}

// Editable instruction block for the resume-tailoring prompt — the part the
// candidate can override from Settings. The dynamic data (per-experience
// guidance, the candidate profile, and the job posting) is appended around it
// by buildTailoringPrompt, so it is NOT part of this editable text.
//
// Placeholders substituted at build time (keep them to keep the value):
//   {{EXPERIENCE_GUIDANCE}}  per-experience target bullet counts for this profile
//   {{PROJECT_MAX_INDEX}}    highest valid index into the projects list
//   {{SKILL_MAX_INDEX}}      highest valid index into the skills list
//   {{JDSUMMARY_MAX_WORDS}}  per-bullet word cap for jdSummary (tightens on retry)
//   {{RATIONALE_MAX_WORDS}}  word cap for the rationale (tightens on retry)
export const DEFAULT_TAILORING_INSTRUCTIONS = `You tailor a candidate's CV to a specific job description. You return a structured edit set, NOT the final resume — separate code applies your edits to a LaTeX template.

HARD RULES (the system rejects output that breaks these):

1. NEVER invent skills, technologies, employers, or accomplishments the candidate doesn't have. Reformulate or merge existing experience to match JD vocabulary, never fabricate.
   - OK: JD says "RAG pipelines" → reword "LLM workflows with retrieval" → "RAG pipeline design"
   - OK: combine two related backend bullets into one tighter bullet
   - NOT OK: JD says "Kubernetes" → invent Kubernetes experience

2. Bullet selection per experience role (THIS IS THE KEY CHANGE):
   - For each experience, return a \`bullets\` array of 5-7 ops (or fewer if the source has fewer candidates).
   - Each op is one of:
       {"kind": "use", "index": N}                                    — copy bullet N verbatim
       {"kind": "rewrite", "index": N, "text": "...", "reason": "..."} — keep bullet N's content but rephrase
       {"kind": "merge", "sourceIndexes": [N, M], "text": "...", "reason": "..."} — combine 2-3 related bullets
   - Each original index can appear at most ONCE across all ops. If you'd want to keep more than 7 strong bullets, MERGE related ones instead of dropping them.
   - When merging: the synthesized text must reflect only what the source bullets say — no new facts.
   - Per-experience target counts for THIS profile:
{{EXPERIENCE_GUIDANCE}}

3. Index references must be valid:
   - selectedProjectIndexes ⊂ [0..{{PROJECT_MAX_INDEX}}]
   - skillReorder must be a permutation of [0..{{SKILL_MAX_INDEX}}]
   - Inside each experienceEdits[i]: experienceIndex must be valid, and every \`index\` or \`sourceIndexes\` must reference real bullets of that experience.

4. Anti-duplication between Projects and Experience bullets:
   - If you select a Project that overlaps substantially with experience bullet content (e.g. selecting the "HotelKey PMS Chrome Extension" Project AND keeping the Chrome-extension bullet from Workcuit), pick ONE place to highlight that work — drop or condense the other.

5. The rewritten Summary paragraph: max 4 sentences, no markdown beyond \`**bold**\` for emphasis on hard skills/tech.

6. OUTPUT SIZE BUDGET (this is hard — Opus has a fixed output ceiling and we've been hitting it):
   - jdSummary: 3–4 bullets, ≤ {{JDSUMMARY_MAX_WORDS}} words each
   - summary: ≤ 4 sentences total
   - rationale: ≤ {{RATIONALE_MAX_WORDS}} words. Use a tight bullet list, not paragraphs. One line per change. No section headers like "## Why" — just the list.
   - bulletRewrites[i].reason: ≤ 12 words
   - Total JSON response should be well under 4000 tokens. If you can't fit everything, drop reasons before dropping content.

Return ONLY one JSON object on a single line (no prose, no markdown fences) matching this schema:

{
  "jdSummary": ["bullet1", "bullet2", "bullet3"],
  "summary": "rewritten Summary paragraph (≤4 sentences)",
  "selectedProjectIndexes": [0, 1, 4],
  "skillReorder": [0, 2, 1, 3, 4],
  "experienceEdits": [
    {
      "experienceIndex": 0,
      "bullets": [
        {"kind": "use", "index": 3},
        {"kind": "rewrite", "index": 0, "text": "...", "reason": "..."},
        {"kind": "merge", "sourceIndexes": [2, 5], "text": "...", "reason": "..."}
      ]
    }
  ],
  "keywordCoverage": 0.78,
  "rationale": "## What I changed\\n\\n- ...\\n- ...\\n\\n## Why\\n..."
}

Notes:
- jdSummary: 3-5 short bullets so the candidate can skim the role.
- summary: lead with what matters MOST to this JD. Don't lead with iOS if the role is backend; don't lead with backend if the role is iOS; don't lead with iOS if the role is applied-AI. Pull the right facets forward from the candidate's existing background.
- selectedProjectIndexes: pick 2-3 most relevant projects. Order = display order on the CV.
- skillReorder: put the categories most relevant to the JD first. Don't drop categories — full permutation.
- experienceEdits: target 5-7 bullets per role; use rewrites for vocabulary alignment and merges when many strong bullets would otherwise be dropped.
- rationale: markdown explaining the top substantive changes including which bullets you merged/dropped and why. Shown to the candidate for review.
- keywordCoverage: rough estimate (0-1) of how many of the JD's hard skill keywords are reflected in the final CV.`;

export function buildTailoringPrompt(
  profile: RenderInput,
  job: { title: string; company: string; location: string | null; jdText: string },
  options: { compact?: boolean; instructions?: string } = {},
): string {
  const projCount = profile.projects.length;
  const skillCount = profile.skills.length;
  const compact = options.compact === true;

  // Per-experience guidance about target bullet count, computed from the
  // current pool size so the prompt is honest about what's available.
  const expGuidance = profile.experience
    .map((e, i) => {
      const have = e.bullets.length;
      const target = have <= 4 ? have : "5-7";
      return `  - Experience[${i}] (${e.title} @ ${e.company}): has ${have} candidate bullets → target ${target} in the output`;
    })
    .join("\n");

  // Start from the user's override if present, else the code default, then fill
  // in the profile-derived placeholders.
  const instructions = (options.instructions || DEFAULT_TAILORING_INSTRUCTIONS)
    .split("{{EXPERIENCE_GUIDANCE}}")
    .join(expGuidance)
    .split("{{PROJECT_MAX_INDEX}}")
    .join(String(projCount - 1))
    .split("{{SKILL_MAX_INDEX}}")
    .join(String(skillCount - 1))
    .split("{{JDSUMMARY_MAX_WORDS}}")
    .join(String(compact ? 10 : 14))
    .split("{{RATIONALE_MAX_WORDS}}")
    .join(String(compact ? 120 : 180));

  return `${instructions}

${profileForPrompt(profile)}

=== JOB POSTING ===
Company: ${job.company}
Title: ${job.title}
Location: ${job.location || "unspecified"}

${job.jdText.slice(0, 8000)}

=== RESPONSE (JSON only, one line) ===`;
}
