// Long-running runner that opens Playwright in headed mode, navigates to a
// job's application URL, and runs the right ATS adapter to fill the form.
// Pauses on the submit step — the user reviews everything in the visible
// Chrome window and clicks Submit themselves.
//
// Spawned as a detached child by /api/jobs/[id]/autofill. Logs are written
// to .scratch/autofill-<jobId>-<ts>.log so the dashboard can show progress.
//
// Usage:  npx tsx scripts/autofill.ts <jobId> [logPath]

import "dotenv/config";
import { promises as fs } from "node:fs";
import { chromium, type Browser } from "playwright";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { loadProfile } from "../src/lib/profile.js";
import { callClaude, extractJson } from "../src/lib/llm.js";
import { buildAnswerPrompt, type AnswerOutput } from "../src/lib/answer-questions.js";
import { pickAdapter } from "../src/lib/autofill/index.js";

const prisma = new PrismaClient();

async function logLine(logPath: string | undefined, line: string) {
  const stamped = `[${new Date().toISOString()}] ${line}`;
  console.log(stamped);
  if (logPath) await fs.appendFile(logPath, stamped + "\n").catch(() => {});
}

async function main() {
  const jobIdArg = process.argv[2];
  const logPath = process.argv[3];
  const jobId = Number(jobIdArg);
  if (!Number.isInteger(jobId)) {
    console.error("usage: tsx scripts/autofill.ts <jobId> [logPath]");
    process.exit(1);
  }

  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { company: true, tailoring: true },
  });
  if (!job) {
    await logLine(logPath, `job ${jobId} not found`);
    process.exit(1);
  }

  await logLine(logPath, `Loaded job: [${job.company.name}] ${job.title}`);
  await logLine(logPath, `Apply URL: ${job.url}`);

  const adapter = pickAdapter(job.url, job.company.atsProvider);
  if (!adapter) {
    await logLine(
      logPath,
      `No adapter for URL/provider (provider=${job.company.atsProvider}). Falling back: use the Apply Assistant section in the dashboard.`,
    );
    process.exit(2);
  }
  await logLine(logPath, `Using adapter: ${adapter.name}`);

  const profile = await loadProfile(job.tailoring?.resumeProfileId ?? job.resumeProfileId);

  let browser: Browser | null = null;
  try {
    browser = await chromium.launch({ headless: false, args: ["--start-maximized"] });
    const context = await browser.newContext({ viewport: null });
    const page = await context.newPage();

    await logLine(logPath, `Navigating to ${job.url} ...`);
    await page.goto(job.url, { waitUntil: "domcontentloaded", timeout: 60_000 });

    // Bind a single-batch generateAnswers used by the adapter for free-form
    // textareas. One LLM call per form rather than one per question.
    const generateAnswers = async (questions: string[]) => {
      if (questions.length === 0) return [];
      await logLine(logPath, `Generating answers for ${questions.length} custom question(s)...`);
      const prompt = buildAnswerPrompt({
        profile,
        job: { title: job.title, company: job.company.name, jdText: job.jdText },
        tailoring: job.tailoring
          ? {
              jdSummary: job.tailoring.jdSummary,
              summaryRewritten: job.tailoring.summaryRewritten,
              rationaleMd: job.tailoring.rationaleMd,
            }
          : null,
        questionsText: questions.map((q, i) => `${i + 1}. ${q}`).join("\n"),
      });
      const raw = await callClaude(prompt, { model: "opus", timeoutMs: 180_000 });
      const parsed = extractJson<AnswerOutput>(raw);
      if (!parsed?.questions) {
        await logLine(logPath, `WARN: could not parse answer response: ${raw.slice(0, 200)}`);
        return [];
      }
      return parsed.questions.map((q) => ({ question: q.question, answer: q.answer }));
    };

    const result = await adapter.fill({
      page,
      profile,
      job: {
        id: job.id,
        title: job.title,
        company: job.company.name,
        jdText: job.jdText,
        applyUrl: job.url,
      },
      tailoring: job.tailoring
        ? {
            pdfPath: job.tailoring.pdfPath,
            jdSummary: job.tailoring.jdSummary,
            summaryRewritten: job.tailoring.summaryRewritten,
            rationaleMd: job.tailoring.rationaleMd,
          }
        : null,
      generateAnswers,
    });

    await logLine(
      logPath,
      `Adapter done. Filled: ${result.standardFieldsFilled.join(", ")} | resume=${result.resumeUploaded} | customQs=${result.customQuestionsAnswered}`,
    );
    if (result.warnings.length > 0) {
      for (const w of result.warnings) await logLine(logPath, `WARN: ${w}`);
    }
    await logLine(
      logPath,
      "READY FOR REVIEW. Browser will stay open. Review every field — including yes/no questions, work-auth, salary — before clicking Submit yourself. Close the browser window when you're done.",
    );

    // Wait until the user closes the page or context. Polling is cheap.
    await new Promise<void>((resolve) => {
      const tick = setInterval(async () => {
        const closed = !browser || !browser.isConnected();
        if (closed) {
          clearInterval(tick);
          resolve();
        }
      }, 1000);
      page.on("close", () => {
        clearInterval(tick);
        resolve();
      });
      context.on("close", () => {
        clearInterval(tick);
        resolve();
      });
    });
    await logLine(logPath, "Browser closed by user. Exiting.");
  } catch (e) {
    await logLine(logPath, `ERROR: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(3);
  } finally {
    if (browser && browser.isConnected()) await browser.close().catch(() => {});
    await prisma.$disconnect();
  }
}

main();
