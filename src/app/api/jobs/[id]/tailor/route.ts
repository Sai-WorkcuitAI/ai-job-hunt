// Spawns scripts/tailor-jobs.ts for a single job as a detached child. The
// child writes its stdout/stderr to a log file the UI can poll.

import { promises as fs } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const maxDuration = 30;

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const jobId = Number(id);
  if (!Number.isInteger(jobId)) return NextResponse.json({ error: "bad id" }, { status: 400 });

  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (!job) return NextResponse.json({ error: "job not found" }, { status: 404 });

  const projectRoot = process.cwd();
  const scratchDir = path.join(projectRoot, ".scratch");
  await fs.mkdir(scratchDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const logName = `tailor-${jobId}-${stamp}.log`;
  const logPath = path.join(scratchDir, logName);
  const fd = await fs.open(logPath, "w");
  const out = fd.createWriteStream();

  const child = spawn(
    "npx",
    ["tsx", path.join("scripts", "tailor-jobs.ts"), "--job", String(jobId), "--rerun"],
    {
      cwd: projectRoot,
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
      env: process.env,
    },
  );
  child.stdout.pipe(out);
  child.stderr.pipe(out);
  child.on("close", () => {
    out.end();
    fd.close().catch(() => {});
  });
  child.unref();

  return NextResponse.json({
    ok: true,
    pid: child.pid,
    logName,
    message: "Tailoring started. Opus call, typically 60–90s.",
  });
}
