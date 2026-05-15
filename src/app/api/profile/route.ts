import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function PATCH(req: Request) {
  const body = (await req.json()) as Partial<{
    fullName: string;
    phone: string | null;
    email: string;
    city: string | null;
    state: string | null;
    country: string | null;
    linkedinUrl: string | null;
    githubUrl: string | null;
    portfolioUrl: string | null;
    websiteUrl: string | null;
    summaryBase: string;
    visaStatus: string | null;
    targetArchetypes: string | null;
  }>;

  const existing = await prisma.profile.findFirst();
  if (!existing) {
    return NextResponse.json({ error: "no profile" }, { status: 404 });
  }

  const data: Record<string, unknown> = {};
  for (const key of [
    "fullName",
    "phone",
    "email",
    "city",
    "state",
    "country",
    "linkedinUrl",
    "githubUrl",
    "portfolioUrl",
    "websiteUrl",
    "summaryBase",
    "visaStatus",
    "targetArchetypes",
  ] as const) {
    if (key in body) data[key] = body[key];
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "no fields" }, { status: 400 });
  }
  const updated = await prisma.profile.update({ where: { id: existing.id }, data });
  return NextResponse.json({ ok: true, profile: updated });
}
