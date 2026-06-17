// Edit or delete a thread's metadata. PATCH updates the editable role title,
// application URL, and company name (re-pointing to an upserted Company row if
// the name changes). DELETE removes the thread; Messages / Tailoring /
// Application cascade away with it.

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 60);
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const jobId = Number(id);
  if (!Number.isInteger(jobId)) return NextResponse.json({ error: "bad id" }, { status: 400 });

  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (!job) return NextResponse.json({ error: "thread not found" }, { status: 404 });

  const body = (await req.json()) as Partial<{ company: string; role: string; url: string }>;
  const data: Record<string, unknown> = {};

  if (typeof body.role === "string" && body.role.trim()) data.title = body.role.trim();
  if (typeof body.url === "string") data.url = body.url.trim();

  if (typeof body.company === "string" && body.company.trim()) {
    const companyName = body.company.trim();
    const company = await prisma.company.upsert({
      where: { name: companyName },
      update: {},
      create: {
        name: companyName,
        atsProvider: "manual",
        atsSlug: slugify(companyName) || "manual",
        sponsorsH1b: "unknown",
        enabled: false,
      },
    });
    data.companyId = company.id;
  }

  const updated = await prisma.job.update({
    where: { id: jobId },
    data,
    include: { company: true },
  });

  return NextResponse.json({
    ok: true,
    company: updated.company.name,
    role: updated.title,
    url: updated.url,
  });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const jobId = Number(id);
  if (!Number.isInteger(jobId)) return NextResponse.json({ error: "bad id" }, { status: 400 });

  await prisma.job.delete({ where: { id: jobId } });
  return NextResponse.json({ ok: true });
}
