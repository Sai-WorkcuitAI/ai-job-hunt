// Kicks off scripts/tailor-jobs.ts for a single job as a detached child that
// outlives the HTTP request, writing stdout/stderr to a log file the UI polls
// via /api/jobs/[id]/tailor/status. Shared by thread creation and regenerate.

import { promises as fs } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

export async function spawnTailoring(jobId: number): Promise<{ logName: string }> {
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

  return { logName };
}
