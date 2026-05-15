import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

type Bullet = { text: string; tags?: string[] };

function validateBullets(b: unknown): Bullet[] {
  if (!Array.isArray(b)) return [];
  return b
    .filter((x) => x && typeof x === "object" && typeof (x as Bullet).text === "string")
    .map((x) => ({
      text: String((x as Bullet).text).trim(),
      tags: Array.isArray((x as Bullet).tags) ? (x as Bullet).tags!.map(String) : [],
    }))
    .filter((x) => x.text.length > 0);
}

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const expId = Number(id);
  if (!Number.isInteger(expId)) return NextResponse.json({ error: "bad id" }, { status: 400 });
  const body = (await req.json()) as Partial<{
    company: string;
    title: string;
    location: string | null;
    startDate: string;
    endDate: string | null;
    bullets: Bullet[];
    orderIndex: number;
  }>;
  const data: Record<string, unknown> = {};
  if (typeof body.company === "string") data.company = body.company.trim();
  if (typeof body.title === "string") data.title = body.title.trim();
  if ("location" in body) data.location = body.location?.toString().trim() || null;
  if (typeof body.startDate === "string") data.startDate = body.startDate.trim();
  if ("endDate" in body) data.endDate = body.endDate?.toString().trim() || null;
  if ("bullets" in body) data.bullets = JSON.stringify(validateBullets(body.bullets));
  if (typeof body.orderIndex === "number") data.orderIndex = body.orderIndex;
  const exp = await prisma.experience.update({ where: { id: expId }, data });
  return NextResponse.json({ ok: true, experience: exp });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const expId = Number(id);
  if (!Number.isInteger(expId)) return NextResponse.json({ error: "bad id" }, { status: 400 });
  await prisma.experience.delete({ where: { id: expId } });
  return NextResponse.json({ ok: true });
}
