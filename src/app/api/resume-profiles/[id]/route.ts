// Update or delete one resume profile.
//   PATCH { name?, description?, summary?, isDefault?: true }
//   DELETE → removes the profile and all of its experience/projects/skills/education.

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { deleteResumeProfile, setDefaultResumeProfile } from "@/lib/resume-profiles";

async function parseId(ctx: { params: Promise<{ id: string }> }): Promise<number | null> {
  const { id } = await ctx.params;
  const n = Number(id);
  return Number.isInteger(n) ? n : null;
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = await parseId(ctx);
  if (id === null) return NextResponse.json({ error: "bad id" }, { status: 400 });
  const existing = await prisma.resumeProfile.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "not found" }, { status: 404 });

  const body = (await req.json()) as {
    name?: string;
    description?: string | null;
    summary?: string;
    isDefault?: boolean;
  };
  const data: { name?: string; description?: string | null; summary?: string } = {};
  if (typeof body.name === "string") {
    const name = body.name.trim();
    if (!name) return NextResponse.json({ error: "name can't be empty" }, { status: 400 });
    data.name = name;
  }
  if ("description" in body) data.description = body.description?.trim() || null;
  if (typeof body.summary === "string") data.summary = body.summary;

  if (Object.keys(data).length > 0) {
    await prisma.resumeProfile.update({ where: { id }, data });
  }
  if (body.isDefault === true) await setDefaultResumeProfile(id);

  const profile = await prisma.resumeProfile.findUnique({ where: { id } });
  return NextResponse.json({ ok: true, profile });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = await parseId(ctx);
  if (id === null) return NextResponse.json({ error: "bad id" }, { status: 400 });
  const r = await deleteResumeProfile(id);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
