// Launches scripts/autofill.ts as a detached child process so the Next.js
// request returns immediately. The child opens a visible Chrome window on
// the user's machine; everything else happens there.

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

  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { company: true, tailoring: true },
  });
  if (!job) return NextResponse.json({ error: "job not found" }, { status: 404 });

  if (!job.tailoring?.pdfPath) {
    return NextResponse.json(
      {
        error:
          "No tailored PDF for this job yet. Run `npm run jobs:tailor -- --job " +
          job.id +
          "` first.",
      },
      { status: 400 },
    );
  }

  const projectRoot = process.cwd();
  const scratchDir = path.join(projectRoot, ".scratch");
  await fs.mkdir(scratchDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const logPath = path.join(scratchDir, `autofill-${jobId}-${stamp}.log`);

  const child = spawn(
    "npx",
    ["tsx", path.join("scripts", "autofill.ts"), String(jobId), logPath],
    {
      cwd: projectRoot,
      detached: true,
      stdio: "ignore",
      env: process.env,
    },
  );
  child.unref();

  return NextResponse.json({
    ok: true,
    pid: child.pid,
    logPath,
    message:
      "Auto-fill launched. A Chrome window should appear shortly. Review every field — especially work-auth, salary, and yes/no questions — before clicking Submit yourself.",
  });
}
