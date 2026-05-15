import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const eduId = Number(id);
  if (!Number.isInteger(eduId)) return NextResponse.json({ error: "bad id" }, { status: 400 });
  const body = (await req.json()) as Partial<{
    institution: string;
    location: string | null;
    degree: string;
    startDate: string;
    endDate: string | null;
    coursework: string[];
    orderIndex: number;
  }>;
  const data: Record<string, unknown> = {};
  if (typeof body.institution === "string") data.institution = body.institution.trim();
  if ("location" in body) data.location = body.location?.toString().trim() || null;
  if (typeof body.degree === "string") data.degree = body.degree.trim();
  if (typeof body.startDate === "string") data.startDate = body.startDate.trim();
  if ("endDate" in body) data.endDate = body.endDate?.toString().trim() || null;
  if ("coursework" in body) {
    data.coursework = Array.isArray(body.coursework) && body.coursework.length > 0
      ? JSON.stringify(body.coursework.map(String).filter(Boolean))
      : null;
  }
  if (typeof body.orderIndex === "number") data.orderIndex = body.orderIndex;
  const edu = await prisma.education.update({ where: { id: eduId }, data });
  return NextResponse.json({ ok: true, education: edu });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const eduId = Number(id);
  if (!Number.isInteger(eduId)) return NextResponse.json({ error: "bad id" }, { status: 400 });
  await prisma.education.delete({ where: { id: eduId } });
  return NextResponse.json({ ok: true });
}
