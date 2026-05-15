// Scores every "new" Job row using Sonnet via `claude -p`.
// Idempotent: only scores jobs whose status is "new". To re-score a job, set
// its status back to "new" or use --rescore (not yet implemented).
//
// Usage: npm run jobs:score [-- --limit N]

import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { loadProfile } from "../src/lib/profile.js";
import { pool } from "../src/lib/llm.js";
import { scoreJob } from "../src/lib/scoring.js";

const prisma = new PrismaClient();

function parseArgs(): { limit: number | null } {
  const args = process.argv.slice(2);
  const limitIdx = args.indexOf("--limit");
  const limit = limitIdx >= 0 ? parseInt(args[limitIdx + 1], 10) : null;
  return { limit: Number.isFinite(limit) ? limit : null };
}

async function main() {
  const { limit } = parseArgs();
  const profile = await loadProfile();
  const jobs = await prisma.job.findMany({
    where: { status: "new" },
    orderBy: { fetchedAt: "desc" },
    take: limit ?? undefined,
    include: { company: true },
  });
  if (jobs.length === 0) {
    console.log("No jobs in status=new to score.");
    return;
  }
  console.log(`Scoring ${jobs.length} jobs with model=sonnet, concurrency=3`);

  let done = 0;
  let okCount = 0;
  let errCount = 0;
  const startedAt = Date.now();

  const results = await pool(jobs, 3, async (job) => {
    try {
      const result = await scoreJob(profile, {
        title: job.title,
        location: job.location,
        remote: job.remote,
        jdText: job.jdText,
      });
      // H1B fallback: the model only sees the JD. If the JD is silent we
      // fall back to the company-level sponsorship status that the user
      // maintains in the Company table. JD-level "no" always wins (legal
      // text in the JD overrides our optimistic company-level "yes").
      const finalSponsorsH1b =
        result.sponsorsH1b === "unknown" ? job.company.sponsorsH1b : result.sponsorsH1b;

      await prisma.job.update({
        where: { id: job.id },
        data: {
          score: result.score,
          scoreReason: result.reason,
          archetype: result.archetype,
          sponsorsH1b: finalSponsorsH1b,
          status: "scored",
          scoredAt: new Date(),
        },
      });
      okCount++;
      done++;
      console.log(
        `[${done}/${jobs.length}] ${result.score.toFixed(1)} ${result.archetype.padEnd(9)} ${result.sponsorsH1b.padEnd(7)} [${job.company.name}] ${job.title}`,
      );
      return result;
    } catch (e) {
      errCount++;
      done++;
      const msg = e instanceof Error ? e.message : String(e);
      console.log(`[${done}/${jobs.length}] ERR  [${job.company.name}] ${job.title}: ${msg.slice(0, 100)}`);
      throw e;
    }
  });

  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  const distribution = await prisma.job.groupBy({
    by: ["status"],
    _count: true,
  });
  console.log(`\nDone in ${elapsedSec}s. ok=${okCount} err=${errCount}`);
  console.log(JSON.stringify(distribution, null, 2));
  void results;
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
