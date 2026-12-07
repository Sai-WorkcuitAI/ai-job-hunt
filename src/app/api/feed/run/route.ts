// "Fetch now" on /feed: starts scripts/fetch-feed.ts in the background (the
// same run the hourly timer does). The script's own lock stops overlaps.

import { NextResponse } from "next/server";
import { promises as fs } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

async function running(): Promise<boolean> {
  try {
    const pid = Number(await fs.readFile(path.join(process.cwd(), ".scratch", "feed.lock"), "utf8"));
    if (!pid) return false;
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export async function POST() {
  if (await running()) {
    return NextResponse.json({ ok: true, alreadyRunning: true });
  }
  const root = process.cwd();
  const dir = path.join(root, ".scratch");
  await fs.mkdir(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const fd = await fs.open(path.join(dir, `feed-${stamp}.log`), "w");
  const out = fd.createWriteStream();
  const child = spawn("npx", ["tsx", path.join("scripts", "fetch-feed.ts")], {
    cwd: root,
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: process.env,
  });
  child.stdout.pipe(out);
  child.stderr.pipe(out);
  child.on("close", () => {
    out.end();
    fd.close().catch(() => {});
  });
  child.unref();
  return NextResponse.json({ ok: true, started: true });
}
