// Picks top-scored jobs and generates a tailored LaTeX resume + PDF + AI
// rationale for each one. Idempotent: a job that already has a Tailoring
// row is skipped unless --rerun is passed.
//
// The actual per-job pipeline lives in src/lib/tailoring/run.ts (runTailoring)
// so it can be shared with the Threads UI. This script is the batch driver:
// argument parsing + job selection.
//
// Usage:
//   npm run jobs:tailor                # top 10 by score, score >= 3.0
//   npm run jobs:tailor -- --top 5
//   npm run jobs:tailor -- --score-min 3.5
//   npm run jobs:tailor -- --job <id>  # tailor one specific job

import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { loadProfile } from "../src/lib/profile.js";
import { runTailoring } from "../src/lib/tailoring/run.js";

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
      const res = await runTailoring({
        prisma: prisma as never,
        jobId: j.id,
        profile,
        projectRoot,
        log: (m) => console.log(m),
      });
      if (!res.ok) console.error(`Job ${j.id} failed: ${res.error}`);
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
