// Builds the prompt for the Apply Assistant: take a candidate's full profile +
// tailoring data for a specific job + pasted application questions, and return
// drafted answers. Same "never invent" rule as tailoring — answers must trace
// back to real profile content.

import type { RenderInput } from "./latex.js";

export type AnsweredQuestion = {
  question: string;
  answer: string;
  kind: "free_text" | "short" | "yes_no" | "numeric";
};

export type AnswerOutput = {
  questions: AnsweredQuestion[];
};

function profileForAnswers(profile: RenderInput): string {
  const lines: string[] = [];
  lines.push(`Name: ${profile.name}`);
  lines.push(`Email: ${profile.email}`);
  if (profile.phone) lines.push(`Phone: ${profile.phone}`);
  if (profile.city && profile.state) lines.push(`Location: ${profile.city}, ${profile.state}`);
  lines.push(`Summary: ${profile.summary}`);
  lines.push("");
  lines.push("Experience:");
  profile.experience.forEach((e) => {
    lines.push(
      `  ${e.title} @ ${e.company} (${e.startDate} – ${e.endDate || "Present"})`,
    );
    e.bullets.forEach((b) => lines.push(`    • ${b.text}`));
  });
  lines.push("");
  lines.push("Projects:");
  profile.projects.forEach((p) => {
    lines.push(`  ${p.name} — ${p.context || ""}`);
    p.bullets.forEach((b) => lines.push(`    • ${b.text}`));
  });
  lines.push("");
  lines.push("Skills:");
  profile.skills.forEach((s) => {
    lines.push(`  ${s.category}: ${s.items.join(", ")}`);
  });
  lines.push("");
  lines.push("Education:");
  profile.education.forEach((e) => {
    lines.push(`  ${e.degree} @ ${e.institution} (${e.startDate} – ${e.endDate || "Present"})`);
  });
  return lines.join("\n");
}

export function buildAnswerPrompt(args: {
  profile: RenderInput;
  job: { title: string; company: string; jdText: string };
  tailoring?: {
    jdSummary?: string | null;
    summaryRewritten?: string | null;
    rationaleMd?: string | null;
  } | null;
  questionsText: string;
}): string {
  const tailoringBlock = args.tailoring
    ? `=== TAILORED FRAMING FOR THIS JOB ===
JD summary (already extracted):
${args.tailoring.jdSummary || "(none)"}

Rewritten summary used on the resume:
${args.tailoring.summaryRewritten || "(none)"}

Why-this-fits rationale:
${args.tailoring.rationaleMd || "(none)"}
`
    : "(no tailored framing — falling back to base profile only)";

  return `You're drafting answers to a job application's free-form questions for a specific candidate. The candidate will copy your answers and paste them into the application form.

HARD RULES:
1. NEVER invent skills, employers, projects, scale numbers, locations, or any other fact. Only use what's in the CANDIDATE PROFILE below.
2. When the candidate's truth doesn't match what the question seems to want (e.g. "have you shipped at consumer scale" and they haven't), be honest — small-but-real is a legitimate framing.
3. For free-text questions, target 2–5 sentences. For yes/no, lead with the yes/no, then one short clause of context if useful.
4. Pull from the tailored framing where relevant — the resume that goes with this application already leads with the JD-relevant angle, and your answers should be consistent with it.
5. Do NOT use markdown bold (\`**\`), bullet characters, em-dashes inside the answer text (use commas / periods), or quotation marks around terms. The answers will be pasted into plain-text form fields — they must read cleanly as raw text.
6. Don't echo the question wording back at the candidate ("I would describe my AI experience as..."). Just answer directly.

Return ONLY one JSON object on a single line (no prose, no markdown fences). Schema:

{
  "questions": [
    {
      "question": "exact text of question 1 as the candidate pasted it",
      "answer": "drafted answer for question 1",
      "kind": "free_text" | "short" | "yes_no" | "numeric"
    },
    ...
  ]
}

Notes on kind:
- "free_text" — typical paragraph answer for "describe X" / "why this company" / "tell us about Y"
- "short" — a one-line answer for short-form fields (e.g. "what's your current salary?")
- "yes_no" — start with "Yes" or "No"; one sentence of context allowed
- "numeric" — a single number (years of experience, salary expectation in USD, etc.)

=== CANDIDATE PROFILE ===
${profileForAnswers(args.profile)}

${tailoringBlock}

=== JOB ===
Company: ${args.job.company}
Title: ${args.job.title}

${args.job.jdText.slice(0, 4000)}

=== QUESTIONS PASTED BY THE CANDIDATE (parse these into separate items) ===
${args.questionsText}

=== RESPONSE (JSON only, one line) ===`;
}
