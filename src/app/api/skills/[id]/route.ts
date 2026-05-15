import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const skillId = Number(id);
  if (!Number.isInteger(skillId)) return NextResponse.json({ error: "bad id" }, { status: 400 });
  const body = (await req.json()) as Partial<{
    category: string;
    items: string[];
    priority: number;
  }>;
  const data: Record<string, unknown> = {};
  if (typeof body.category === "string") data.category = body.category.trim();
  if ("items" in body) {
    const items = Array.isArray(body.items)
      ? body.items.map(String).map((s) => s.trim()).filter(Boolean)
      : [];
    data.items = JSON.stringify(items);
  }
  if (typeof body.priority === "number") data.priority = body.priority;
  const skill = await prisma.skill.update({ where: { id: skillId }, data });
  return NextResponse.json({ ok: true, skill });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const skillId = Number(id);
  if (!Number.isInteger(skillId)) return NextResponse.json({ error: "bad id" }, { status: 400 });
  await prisma.skill.delete({ where: { id: skillId } });
  return NextResponse.json({ ok: true });
}
