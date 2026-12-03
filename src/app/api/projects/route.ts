import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { resolveResumeProfileId } from "@/lib/profile";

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

export async function POST(req: Request) {
  const body = (await req.json()) as {
    name: string;
    context?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    bullets: Bullet[];
    tags?: string[];
    isPersonal?: boolean;
    url?: string | null;
    orderIndex?: number;
  };
  if (!body.name?.trim()) {
    return NextResponse.json({ error: "name required" }, { status: 400 });
  }
  const resumeProfileId = await resolveResumeProfileId(
    (body as { resumeProfileId?: unknown }).resumeProfileId,
  );
  if (!resumeProfileId) {
    return NextResponse.json({ error: "resume profile not found" }, { status: 400 });
  }
  const maxOrder = await prisma.project.aggregate({
    where: { resumeProfileId },
    _max: { orderIndex: true },
  });
  const proj = await prisma.project.create({
    data: {
      resumeProfileId,
      name: body.name.trim(),
      context: body.context?.trim() || null,
      startDate: body.startDate?.trim() || null,
      endDate: body.endDate?.trim() || null,
      url: body.url?.trim() || null,
      isPersonal: body.isPersonal ?? false,
      bullets: JSON.stringify(validateBullets(body.bullets)),
      tags: JSON.stringify(Array.isArray(body.tags) ? body.tags.map(String) : []),
      orderIndex: body.orderIndex ?? (maxOrder._max.orderIndex ?? -1) + 1,
    },
  });
  return NextResponse.json({ ok: true, project: proj });
}
