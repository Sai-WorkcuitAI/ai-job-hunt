import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

const VALID_PROVIDERS = new Set(["greenhouse", "ashby", "lever", "workday", "other"]);
const VALID_SPONSORS = new Set(["yes", "no", "unknown"]);

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const companyId = Number(id);
  if (!Number.isInteger(companyId)) {
    return NextResponse.json({ error: "bad id" }, { status: 400 });
  }
  const body = (await req.json()) as Partial<{
    name: string;
    atsProvider: string;
    atsSlug: string;
    sponsorsH1b: string;
    url: string | null;
    notes: string | null;
    enabled: boolean;
  }>;

  const data: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim()) data.name = body.name.trim();
  if (typeof body.atsProvider === "string") {
    if (!VALID_PROVIDERS.has(body.atsProvider))
      return NextResponse.json({ error: "invalid atsProvider" }, { status: 400 });
    data.atsProvider = body.atsProvider;
  }
  if (typeof body.atsSlug === "string") data.atsSlug = body.atsSlug.trim();
  if (typeof body.sponsorsH1b === "string") {
    if (!VALID_SPONSORS.has(body.sponsorsH1b))
      return NextResponse.json({ error: "invalid sponsorsH1b" }, { status: 400 });
    data.sponsorsH1b = body.sponsorsH1b;
  }
  if ("url" in body) data.url = body.url ?? null;
  if ("notes" in body) data.notes = body.notes ?? null;
  if (typeof body.enabled === "boolean") data.enabled = body.enabled;

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "no fields to update" }, { status: 400 });
  }

  const updated = await prisma.company.update({ where: { id: companyId }, data });
  return NextResponse.json({ ok: true, company: updated });
}
