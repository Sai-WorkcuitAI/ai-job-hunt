// Tail the most recent ~200 lines of a fetch log so the UI can show
// progress. Defensive: validates the requested filename is a fetch log
// inside .scratch/ and nothing else.

import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const logName = url.searchParams.get("log") || "";
  if (!/^fetch-[0-9A-Za-z\-]+\.log$/.test(logName)) {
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
    return NextResponse.json({ error: "log not found" }, { status: 404 });
  }

  const lines = content.split("\n").filter(Boolean);
  const tail = lines.slice(-200);
  const done = lines.some((l) => l.includes("=== DONE ==="));
  return NextResponse.json({ ok: true, done, lines: tail });
}
