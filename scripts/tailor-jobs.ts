// Picks top-scored jobs and generates a tailored LaTeX resume + PDF + AI
// rationale for each one. Idempotent: a job that already has a Tailoring
// row is skipped unless --rerun is passed.
//
// Usage:
//   npm run jobs:tailor                # top 10 by score, score >= 3.0
//   npm run jobs:tailor -- --top 5
//   npm run jobs:tailor -- --score-min 3.5
//   npm run jobs:tailor -- --job <id>  # tailor one specific job

import "dotenv/config";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { loadProfile } from "../src/lib/profile.js";
import { callClaude, extractJson } from "../src/lib/llm.js";
import { renderTex } from "../src/lib/latex.js";
import { buildTailoringPrompt, type TailoringOutput } from "../src/lib/tailoring/prompt.js";
import { applyTailoring } from "../src/lib/tailoring/apply.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const prisma = new PrismaClient();

type Args = {
  top: number;
  scoreMin: number;
  jobId: number | null;
  rerun: boolean;
};

function parseArgs(): Args {
  const a = process.argv.slice(2);
  const get = (flag: string) => {
    const i = a.indexOf(flag);
    return i >= 0 ? a[i + 1] : null;
  };
  return {
    top: Number(get("--top") || 10),
    scoreMin: Number(get("--score-min") || 3.0),
    jobId: get("--job") ? Number(get("--job")) : null,
    rerun: a.includes("--rerun"),
  };
}

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 60);
}

function compileTex(texPath: string, pdfPath: string): Promise<number> {
  return new Promise((resolve) => {
    const proc = spawn(
      "node",
      [path.join(projectRoot, "scripts", "generate-latex.mjs"), texPath, pdfPath],
      { cwd: projectRoot, stdio: ["ignore", "pipe", "pipe"] },
    );
    let stderr = "";
    proc.stderr.on("data", (d) => (stderr += d.toString()));
    proc.on("close", (code) => {
      if (code !== 0 && stderr) console.error(stderr);
      resolve(code ?? 1);
    });
  });
}

async function tailorOne(jobId: number, profile: Awaited<ReturnType<typeof loadProfile>>) {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { company: true, tailoring: true },
  });
  if (!job) {
    console.error(`Job ${jobId} not found`);
    return;
  }

  console.log(`Tailoring [${job.company.name}] ${job.title} (score ${job.score?.toFixed(1)})`);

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
      { compact: attempt === "compact" },
    );
    raw = await callClaude(prompt, { model: "opus", timeoutMs: 240_000 });
    parsed = extractJson<TailoringOutput>(raw);
    if (parsed) break;
    console.error(
      `Could not parse tailoring response (${attempt} attempt). Likely Opus output truncation. ${attempt === "default" ? "Retrying with compact prompt..." : "Giving up."}`,
    );
  }
  if (!parsed) {
    console.error(raw.slice(0, 500));
    return;
  }

  const { result: tailored, warnings } = applyTailoring(profile, parsed);
  if (warnings.length > 0) {
    console.warn(`  warnings: ${warnings.join("; ")}`);
  }

  const tex = await renderTex(tailored, path.join(projectRoot, "templates", "cv-template.tex"));
  const outDir = path.join(projectRoot, "output", String(job.id));
  await fs.mkdir(outDir, { recursive: true });
  const slug = `${slugify(job.company.name)}-${slugify(job.title)}`;
  const texPath = path.join(outDir, `cv-${slug}.tex`);
  const pdfPath = path.join(outDir, `cv-${slug}.pdf`);
  await fs.writeFile(texPath, tex, "utf-8");
  const compileCode = await compileTex(texPath, pdfPath);
  const pdfOk = compileCode === 0;

  await prisma.tailoring.upsert({
    where: { jobId: job.id },
    create: {
      jobId: job.id,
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
    },
    update: {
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
    },
  });

  await prisma.job.update({
    where: { id: job.id },
    data: { status: "tailored", tailoredAt: new Date() },
  });

  console.log(`  → ${pdfOk ? pdfPath : "(PDF compile failed)"}`);
}

async function main() {
  const args = parseArgs();
  const profile = await loadProfile();

  let jobs: { id: number }[] = [];
  if (args.jobId) {
    jobs = [{ id: args.jobId }];
  } else {
    jobs = await prisma.job.findMany({
      where: {
        status: { in: args.rerun ? ["scored", "tailored"] : ["scored"] },
        score: { gte: args.scoreMin },
        sponsorsH1b: { not: "no" },
      },
      orderBy: { score: "desc" },
      take: args.top,
      select: { id: true },
    });
  }

  if (jobs.length === 0) {
    console.log("No jobs match the tailoring filter.");
    return;
  }
  console.log(`Tailoring ${jobs.length} jobs (sequentially — Opus calls are heavy)`);

  for (const j of jobs) {
    try {
      await tailorOne(j.id, profile);
    } catch (e) {
      console.error(`Job ${j.id} failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
