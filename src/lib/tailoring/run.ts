// Shared tailoring runner. Extracted from scripts/tailor-jobs.ts so the same
// "JD → LLM edit set → LaTeX → PDF → Tailoring row" pipeline can be invoked
// both from the CLI (npm run jobs:tailor) and from the Threads UI.
//
// Deliberately framework-agnostic: it takes a PrismaClient instance and uses
// only relative imports + node built-ins, so it runs unchanged under `tsx`
// (the CLI) and under the Next.js server runtime.

import { promises as fs } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { getDefaultResumeProfileId, loadProfile } from "../profile.js";
import { callClaude, extractJson } from "../llm.js";
import { renderTex } from "../latex.js";
import type { RenderInput } from "../latex.js";
import { buildTailoringPrompt, type TailoringOutput } from "./prompt.js";
import { applyTailoring } from "./apply.js";
import { SETTING_KEYS, getSettingValue } from "../settings.js";

// Loose Prisma type — the concrete client lives in src/generated and we don't
// want to couple this module to the `@/` path alias (which tsx can't resolve).
type PrismaLike = {
  job: {
    findUnique: (args: unknown) => Promise<{
      id: number;
      title: string;
      location: string | null;
      jdText: string;
      company: { name: string };
      tailoring: unknown;
      resumeProfileId: number | null;
    } | null>;
    update: (args: unknown) => Promise<unknown>;
  };
  tailoring: { upsert: (args: unknown) => Promise<unknown> };
  setting: {
    findUnique: (args: { where: { key: string } }) => Promise<{ value: string } | null>;
  };
};

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 60);
}

function compileTex(
  projectRoot: string,
  texPath: string,
  pdfPath: string,
): Promise<{ code: number; stderr: string }> {
  return new Promise((resolve) => {
    const proc = spawn(
      "node",
      [path.join(projectRoot, "scripts", "generate-latex.mjs"), texPath, pdfPath],
      { cwd: projectRoot, stdio: ["ignore", "pipe", "pipe"] },
    );
    let stderr = "";
    proc.stderr.on("data", (d) => (stderr += d.toString()));
    proc.on("close", (code) => resolve({ code: code ?? 1, stderr }));
  });
}

export type RunTailoringResult = {
  ok: boolean;
  pdfPath: string | null;
  warnings: string[];
  error?: string;
};

// Tailor a single job end to end. Idempotent at the Tailoring row level
// (upsert). Returns a structured result rather than throwing for the common
// "model output unparseable" / "compile failed" cases so callers can react.
export async function runTailoring(opts: {
  prisma: PrismaLike;
  jobId: number;
  profile?: RenderInput;
  projectRoot?: string;
  log?: (msg: string) => void;
}): Promise<RunTailoringResult> {
  const { prisma, jobId } = opts;
  const projectRoot = opts.projectRoot || process.cwd();
  const log = opts.log || (() => {});

  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { company: true, tailoring: true },
  });
  if (!job) {
    return { ok: false, pdfPath: null, warnings: [], error: `Job ${jobId} not found` };
  }

  // Tailor from the job's chosen resume profile, else the default one. A
  // preloaded `opts.profile` (batch CLI) is only reused for default-profile jobs.
  const resumeProfileId = job.resumeProfileId ?? (await getDefaultResumeProfileId());
  const profile =
    !job.resumeProfileId && opts.profile ? opts.profile : await loadProfile(resumeProfileId);

  log(`Tailoring [${job.company.name}] ${job.title} (resume profile #${resumeProfileId})`);

  // User-editable prompt instructions (Settings → Resume prompt). Null ⇒ default.
  const resumeInstructions =
    (await getSettingValue(prisma, SETTING_KEYS.resumePrompt)) ?? undefined;

  // First attempt — default verbosity. If the JSON is truncated, retry once
  // with a compact prompt that asks for tighter outputs.
  let parsed: TailoringOutput | null = null;
  let raw = "";
  for (const attempt of ["default", "compact"] as const) {
    const prompt = buildTailoringPrompt(
      profile,
      {
        title: job.title,
        company: job.company.name,
        location: job.location,
        jdText: job.jdText,
      },
      { compact: attempt === "compact", instructions: resumeInstructions },
    );
    raw = await callClaude(prompt, { model: "opus", timeoutMs: 240_000 });
    parsed = extractJson<TailoringOutput>(raw);
    if (parsed) break;
    log(
      `Could not parse tailoring response (${attempt} attempt). ${attempt === "default" ? "Retrying compact…" : "Giving up."}`,
    );
  }
  if (!parsed) {
    return {
      ok: false,
      pdfPath: null,
      warnings: [],
      error: "Could not parse tailoring response (model output likely truncated)",
    };
  }

  const { result: tailored, warnings } = applyTailoring(profile, parsed);
  if (warnings.length > 0) log(`  warnings: ${warnings.join("; ")}`);

  const tex = await renderTex(tailored, path.join(projectRoot, "templates", "cv-template.tex"));
  const outDir = path.join(projectRoot, "output", String(job.id));
  await fs.mkdir(outDir, { recursive: true });
  const slug = `${slugify(job.company.name)}-${slugify(job.title)}`;
  const texPath = path.join(outDir, `cv-${slug}.tex`);
  const pdfPath = path.join(outDir, `cv-${slug}.pdf`);
  await fs.writeFile(texPath, tex, "utf-8");
  const { code, stderr } = await compileTex(projectRoot, texPath, pdfPath);
  const pdfOk = code === 0;
  if (!pdfOk && stderr) log(stderr);

  const data = {
    texPath,
    pdfPath: pdfOk ? pdfPath : null,
    jdSummary: (parsed.jdSummary || []).join("\n"),
    summaryRewritten: parsed.summary || "",
    projectIdsSelected: JSON.stringify(parsed.selectedProjectIndexes || []),
    skillsReordered: JSON.stringify(parsed.skillReorder || []),
    experienceEdits: JSON.stringify(parsed.experienceEdits || []),
    rationaleMd: parsed.rationale || "",
    keywordCoverage: typeof parsed.keywordCoverage === "number" ? parsed.keywordCoverage : null,
    modelUsed: "opus",
    resumeProfileId,
  };

  await prisma.tailoring.upsert({
    where: { jobId: job.id },
    create: { jobId: job.id, ...data },
    update: data,
  });

  await prisma.job.update({
    where: { id: job.id },
    data: { status: "tailored", tailoredAt: new Date() },
  });

  log(`  → ${pdfOk ? pdfPath : "(PDF compile failed)"}`);
  return {
    ok: true,
    pdfPath: pdfOk ? pdfPath : null,
    warnings,
    error: pdfOk ? undefined : "PDF compile failed",
  };
}
