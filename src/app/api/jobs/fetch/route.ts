// Spawns scripts/fetch-and-score.ts as a detached child. Returns the log
// file path the UI can poll for progress.

import { promises as fs } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const maxDuration = 30;

export async function POST(req: Request) {
  const body = (await req.json()) as {
    companyIds?: number[];
    roleKeyword?: string;
    autoScore?: boolean;
  };

  let companyIdsArg: string | null = null;
  if (Array.isArray(body.companyIds) && body.companyIds.length > 0) {
    const ids = body.companyIds.filter((n) => Number.isInteger(n));
    // Verify the IDs actually exist + are enabled.
    const valid = await prisma.company.findMany({
      where: { id: { in: ids }, enabled: true },
      select: { id: true },
    });
    if (valid.length === 0) {
      return NextResponse.json(
        { error: "No enabled companies match the provided IDs" },
        { status: 400 },
      );
    }
    companyIdsArg = valid.map((v) => v.id).join(",");
  }

  const roleKeyword =
    typeof body.roleKeyword === "string" && body.roleKeyword.trim().length > 0
      ? body.roleKeyword.trim()
      : null;
  const autoScore = body.autoScore !== false; // default true

  const projectRoot = process.cwd();
  const scratchDir = path.join(projectRoot, ".scratch");
  await fs.mkdir(scratchDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const logName = `fetch-${stamp}.log`;
  const logPath = path.join(scratchDir, logName);
  await fs.writeFile(logPath, "", "utf-8");

  const args = ["tsx", "scripts/fetch-and-score.ts", "--log", logPath];
  if (companyIdsArg) args.push("--companies", companyIdsArg);
  if (roleKeyword) args.push("--role-keyword", roleKeyword);
  if (autoScore) args.push("--also-score");

  const child = spawn("npx", args, {
    cwd: projectRoot,
    detached: true,
    stdio: "ignore",
    env: process.env,
  });
  child.unref();

  return NextResponse.json({
    ok: true,
    pid: child.pid,
    logName,
    autoScore,
    companies: companyIdsArg,
    roleKeyword,
  });
}
