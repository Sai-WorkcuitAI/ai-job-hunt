// Status for a single-job tailoring run. Reads the named log (path-validated)
// and checks the DB for a Tailoring row with a pdfPath. "Done" = the row
// exists OR the log says it failed.

import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const jobId = Number(id);
  if (!Number.isInteger(jobId)) return NextResponse.json({ error: "bad id" }, { status: 400 });

  const url = new URL(req.url);
  const logName = url.searchParams.get("log") || "";
  if (!/^tailor-\d+-[0-9A-Za-z\-]+\.log$/.test(logName)) {
    return NextResponse.json({ error: "invalid log name" }, { status: 400 });
  }

  const projectRoot = process.cwd();
  const logPath = path.resolve(projectRoot, ".scratch", logName);
  if (!logPath.startsWith(path.resolve(projectRoot, ".scratch") + path.sep)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  let content = "";
  try {
    content = await fs.readFile(logPath, "utf-8");
  } catch {
    // Log not flushed yet; treat as still running.
    content = "";
  }
  const lines = content.split("\n").filter(Boolean);
  const tail = lines.slice(-50);

  // The script prints the final PDF path as `  → <path>` on success.
  const success = /→\s+\/.+\.pdf$/m.test(content);
  const failure = /failed|Could not parse tailoring response/i.test(content);

  const tailoring = await prisma.tailoring.findUnique({
    where: { jobId },
    select: { pdfPath: true },
  });

  const done = success || failure || !!tailoring?.pdfPath;
  return NextResponse.json({
    ok: true,
    done,
    success: success || !!tailoring?.pdfPath,
    failure: !success && failure,
    hasPdf: !!tailoring?.pdfPath,
    lines: tail,
  });
}
