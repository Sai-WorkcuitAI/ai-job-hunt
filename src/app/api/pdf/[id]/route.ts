import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

// Streams the tailored PDF for a job. We resolve from DB rather than letting
// the client name files directly, so the URL space stays opaque.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const jobId = Number(id);
  if (!Number.isInteger(jobId)) return NextResponse.json({ error: "bad id" }, { status: 400 });

  const tailoring = await prisma.tailoring.findUnique({ where: { jobId } });
  if (!tailoring?.pdfPath) {
    return NextResponse.json({ error: "no pdf" }, { status: 404 });
  }

  // Defensive: ensure the resolved path is inside the project's output dir.
  const projectRoot = process.cwd();
  const outputDir = path.resolve(projectRoot, "output");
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
