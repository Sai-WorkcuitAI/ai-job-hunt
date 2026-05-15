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
  const projId = Number(id);
  if (!Number.isInteger(projId)) return NextResponse.json({ error: "bad id" }, { status: 400 });
  const body = (await req.json()) as Partial<{
    name: string;
    context: string | null;
    startDate: string | null;
    endDate: string | null;
    bullets: Bullet[];
    tags: string[];
    isPersonal: boolean;
    url: string | null;
    orderIndex: number;
  }>;
  const data: Record<string, unknown> = {};
  if (typeof body.name === "string") data.name = body.name.trim();
  if ("context" in body) data.context = body.context?.toString().trim() || null;
  if ("startDate" in body) data.startDate = body.startDate?.toString().trim() || null;
  if ("endDate" in body) data.endDate = body.endDate?.toString().trim() || null;
  if ("url" in body) data.url = body.url?.toString().trim() || null;
  if (typeof body.isPersonal === "boolean") data.isPersonal = body.isPersonal;
  if ("bullets" in body) data.bullets = JSON.stringify(validateBullets(body.bullets));
  if ("tags" in body) data.tags = JSON.stringify(Array.isArray(body.tags) ? body.tags.map(String) : []);
  if (typeof body.orderIndex === "number") data.orderIndex = body.orderIndex;
  const proj = await prisma.project.update({ where: { id: projId }, data });
  return NextResponse.json({ ok: true, project: proj });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const projId = Number(id);
  if (!Number.isInteger(projId)) return NextResponse.json({ error: "bad id" }, { status: 400 });
  await prisma.project.delete({ where: { id: projId } });
  return NextResponse.json({ ok: true });
}
