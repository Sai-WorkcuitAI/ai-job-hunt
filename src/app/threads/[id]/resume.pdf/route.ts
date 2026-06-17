// Serves the generated resume PDF for a thread at /threads/[id]/resume.pdf.
// Resolves the path from the DB (never trusts a client-supplied path) and
// confirms it stays inside the project's output directory.

import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const jobId = Number(id);
  if (!Number.isInteger(jobId)) return NextResponse.json({ error: "bad id" }, { status: 400 });

  const tailoring = await prisma.tailoring.findUnique({ where: { jobId } });
  if (!tailoring?.pdfPath) {
    return NextResponse.json({ error: "no pdf" }, { status: 404 });
  }

  const outputDir = path.resolve(process.cwd(), "output");
  const resolved = path.resolve(tailoring.pdfPath);
  if (!resolved.startsWith(outputDir + path.sep)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  try {
    const buf = await fs.readFile(resolved);
    return new NextResponse(buf as BodyInit, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${path.basename(resolved)}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return NextResponse.json(
      { error: "read failed", detail: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
