import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function POST(req: Request) {
  const body = (await req.json()) as { category: string; items: string[]; priority?: number };
  if (!body.category?.trim()) {
    return NextResponse.json({ error: "category required" }, { status: 400 });
  }
  const items = Array.isArray(body.items)
    ? body.items.map(String).map((s) => s.trim()).filter(Boolean)
    : [];
  const maxPri = await prisma.skill.aggregate({ _max: { priority: true } });
  const skill = await prisma.skill.create({
    data: {
      category: body.category.trim(),
      items: JSON.stringify(items),
      priority: body.priority ?? (maxPri._max.priority ?? 100) - 10,
    },
  });
  return NextResponse.json({ ok: true, skill });
}
