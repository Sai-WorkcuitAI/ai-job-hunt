// Wrapper that chains fetch then optional scoring of the just-inserted jobs.
// Single log file is the source of truth for UI status polling.
//
// Spawned by POST /api/jobs/fetch with these flags:
//   --companies 1,3,7
//   --role-keyword "ios"
//   --also-score      (chain to scoring after fetch completes)
//   --log <path>      (path to append progress to)

import "dotenv/config";
import { promises as fs } from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");

type Args = {
  companies: string | null;
  roleKeyword: string | null;
  alsoScore: boolean;
  logPath: string | null;
};

function parseArgs(): Args {
  const a = process.argv.slice(2);
  const get = (flag: string) => {
    const i = a.indexOf(flag);
    return i >= 0 ? a[i + 1] : null;
  };
  return {
    companies: get("--companies"),
    roleKeyword: get("--role-keyword"),
    alsoScore: a.includes("--also-score"),
    logPath: get("--log"),
  };
}

async function logLine(line: string, logPath: string | null) {
  const stamped = `[${new Date().toISOString()}] ${line}`;
  console.log(stamped);
  if (logPath) await fs.appendFile(logPath, stamped + "\n").catch(() => {});
}

function runChild(cmd: string, args: string[], logPath: string | null): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd: projectRoot,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const handle = async (chunk: Buffer) => {
      const text = chunk.toString();
      for (const line of text.split("\n")) {
        if (!line.trim()) continue;
        await logLine(line, logPath);
      }
    };
    child.stdout.on("data", handle);
    child.stderr.on("data", handle);
    child.on("close", (code) => resolve(code ?? 1));
  });
}

async function main() {
  const args = parseArgs();
  await logLine(
    `=== fetch-and-score starting (companies=${args.companies || "all"}, roleKeyword=${args.roleKeyword || "(none)"}, alsoScore=${args.alsoScore}) ===`,
    args.logPath,
  );

  const fetchArgs = ["tsx", "scripts/fetch-jobs.ts"];
  if (args.companies) fetchArgs.push("--companies", args.companies);
  if (args.roleKeyword) fetchArgs.push("--role-keyword", args.roleKeyword);

  const fetchCode = await runChild("npx", fetchArgs, args.logPath);
  if (fetchCode !== 0) {
    await logLine(`fetch exited with code ${fetchCode}`, args.logPath);
    await logLine("=== DONE ===", args.logPath);
    process.exit(fetchCode);
  }

  if (args.alsoScore) {
    await logLine("--- starting scoring pass on new jobs ---", args.logPath);
    const scoreCode = await runChild("npx", ["tsx", "scripts/score-jobs.ts"], args.logPath);
    if (scoreCode !== 0) {
      await logLine(`scoring exited with code ${scoreCode}`, args.logPath);
    }
  }

  await logLine("=== DONE ===", args.logPath);
}

main().catch(async (e) => {
  console.error(e);
});
