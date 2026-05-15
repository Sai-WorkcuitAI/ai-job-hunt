// LaTeX rendering for the CV template.
//
// Two concerns live here:
//   1) escape(): deterministic LaTeX-safe escaping of arbitrary user text
//      content. Done in TypeScript before any LLM-rewritten content reaches
//      the .tex file, so the LLM never has to think about \&, \%, \_, etc.
//   2) render(): assembles the .tex from the template at templates/cv-template.tex
//      and a structured Profile snapshot.

import { promises as fs } from "node:fs";
import path from "node:path";

export type Bullet = { text: string; tags?: string[] };

export type ExperienceBlock = {
  company: string;
  title: string;
  location?: string | null;
  startDate: string;
  endDate?: string | null;
  bullets: Bullet[];
};

export type ProjectBlock = {
  name: string;
  context?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  bullets: Bullet[];
  url?: string | null;
};

export type SkillBlock = {
  category: string;
  items: string[];
};

export type EducationBlock = {
  institution: string;
  location?: string | null;
  degree: string;
  startDate: string;
  endDate?: string | null;
  coursework?: string[] | null;
};

export type ContactLink = {
  url: string;
  display: string; // already plain text, will be escaped + wrapped in \underline
};

export type RenderInput = {
  name: string;
  phone?: string | null;
  email: string;
  city?: string | null;
  state?: string | null;
  links: ContactLink[]; // LinkedIn / Portfolio / GitHub etc.
  summary: string;
  education: EducationBlock[];
  experience: ExperienceBlock[];
  projects: ProjectBlock[];
  skills: SkillBlock[];
};

// ---- escaping ----

// Escape user-supplied text content for LaTeX body.
// Order matters: backslash first, then the rest.
export function escape(input: string): string {
  if (!input) return "";
  return input
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/&/g, "\\&")
    .replace(/%/g, "\\%")
    .replace(/\$/g, "\\$")
    .replace(/#/g, "\\#")
    .replace(/_/g, "\\_")
    .replace(/\{/g, "\\{")
    .replace(/\}/g, "\\}")
    .replace(/~/g, "\\textasciitilde{}")
    .replace(/\^/g, "\\textasciicircum{}")
    .replace(/±/g, "$\\pm$")
    .replace(/→/g, "$\\rightarrow$")
    .replace(/–/g, "--") // en dash
    .replace(/—/g, "---") // em dash
    .replace(/’/g, "'")
    .replace(/“|”/g, '"');
}

// Re-render text that uses simple markdown-ish bold (`**foo**`) into
// `\textbf{foo}`. Everything else flows through escape().
// We process bold spans before escape so the asterisks survive, but the
// surrounded text must still be escaped.
export function escapeWithBold(input: string): string {
  if (!input) return "";
  const parts = input.split(/(\*\*[^*]+\*\*)/g);
  return parts
    .map((part) => {
      const match = part.match(/^\*\*([^*]+)\*\*$/);
      if (match) {
        return `\\textbf{${escape(match[1])}}`;
      }
      return escape(part);
    })
    .join("");
}

// URLs go into the first argument of \href{}{}. They must NOT be LaTeX-escaped.
// We trust them as-is but do a defensive percent-encode on space characters.
export function safeUrl(url: string): string {
  return url.replace(/\s/g, "%20");
}

// ---- block rendering ----

function renderContactLine(input: RenderInput): string {
  const pieces: string[] = [];
  if (input.phone) pieces.push(escape(input.phone));
  pieces.push(
    `\\href{mailto:${safeUrl(input.email)}}{\\underline{${escape(input.email)}}}`,
  );
  const cityState = [input.city, input.state].filter(Boolean).join(", ");
  if (cityState) pieces.push(escape(cityState));
  for (const link of input.links) {
    pieces.push(
      `\\href{${safeUrl(link.url)}}{\\underline{${escape(link.display)}}}`,
    );
  }
  return pieces.join(" $|$\n    ");
}

function renderEducation(blocks: EducationBlock[]): string {
  const out: string[] = [];
  for (const b of blocks) {
    const dateRange = `${escape(b.startDate)} -- ${b.endDate ? escape(b.endDate) : "Present"}`;
    out.push(
      `  \\resumeSubheading\n` +
        `    {${escape(b.institution)}}{${escape(b.location || "")}}\n` +
        `    {${escape(b.degree)}}{${dateRange}}`,
    );
    if (b.coursework && b.coursework.length > 0) {
      out.push(
        `    \\resumeItemListStart\n` +
          `      \\resumeItem{\\textbf{Coursework:} ${escape(b.coursework.join(", "))}}\n` +
          `    \\resumeItemListEnd`,
      );
    }
  }
  return out.join("\n\n");
}

function renderExperience(blocks: ExperienceBlock[]): string {
  const out: string[] = [];
  for (const b of blocks) {
    const dateRange = `${escape(b.startDate)} -- ${b.endDate ? escape(b.endDate) : "Present"}`;
    const items = b.bullets
      .map((bl) => `    \\resumeItem{${escapeWithBold(bl.text)}}`)
      .join("\n");
    out.push(
      `\\resumeSubheading\n` +
        `  {${escape(b.title)}}{${dateRange}}\n` +
        `  {${escape(b.company)}}{${escape(b.location || "")}}\n` +
        `  \\resumeItemListStart\n` +
        `${items}\n` +
        `  \\resumeItemListEnd`,
    );
  }
  return out.join("\n\n");
}

function renderProjects(blocks: ProjectBlock[]): string {
  const out: string[] = [];
  for (const b of blocks) {
    const nameInline = b.url
      ? `\\href{${safeUrl(b.url)}}{\\textbf{${escape(b.name)}}}`
      : `\\textbf{${escape(b.name)}}`;
    const heading = b.context
      ? `${nameInline} $|$ \\emph{${escape(b.context)}}`
      : nameInline;
    const dateRange = b.startDate
      ? `${escape(b.startDate)}${b.endDate ? ` -- ${escape(b.endDate)}` : ""}`
      : "";
    const items = b.bullets
      .map((bl) => `      \\resumeItem{${escapeWithBold(bl.text)}}`)
      .join("\n");
    out.push(
      `  \\resumeProjectHeading\n` +
        `    {${heading}}{${dateRange}}\n` +
        `    \\resumeItemListStart\n` +
        `${items}\n` +
        `    \\resumeItemListEnd`,
    );
  }
  return out.join("\n\n");
}

function renderSkills(blocks: SkillBlock[]): string {
  const lines = blocks.map((b, i) => {
    const items = b.items.map(escape).join(", ");
    const suffix = i === blocks.length - 1 ? "" : " \\\\";
    return `    \\textbf{${escape(b.category)}}{: ${items}}${suffix}`;
  });
  return lines.join("\n");
}

// ---- top-level renderer ----

export async function renderTex(input: RenderInput, templatePath?: string): Promise<string> {
  const tplPath =
    templatePath ||
    path.join(process.cwd(), "templates", "cv-template.tex");
  const template = await fs.readFile(tplPath, "utf-8");

  const replacements: Record<string, string> = {
    "{{NAME}}": escape(input.name),
    "{{CONTACT_LINE}}": renderContactLine(input),
    "{{SUMMARY}}": escapeWithBold(input.summary),
    "{{EDUCATION}}": renderEducation(input.education),
    "{{EXPERIENCE}}": renderExperience(input.experience),
    "{{PROJECTS}}": renderProjects(input.projects),
    "{{SKILLS}}": renderSkills(input.skills),
  };

  let out = template;
  for (const [key, value] of Object.entries(replacements)) {
    out = out.split(key).join(value);
  }
  return out;
}
