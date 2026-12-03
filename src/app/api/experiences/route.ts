import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { resolveResumeProfileId } from "@/lib/profile";

type Bullet = { text: string; tags?: string[] };
type Body = {
  company: string;
  title: string;
  location?: string | null;
  startDate: string;
  endDate?: string | null;
  bullets: Bullet[];
  orderIndex?: number;
};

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
  const body = (await req.json()) as Body;
  if (!body.company?.trim() || !body.title?.trim() || !body.startDate?.trim()) {
    return NextResponse.json({ error: "company, title, startDate required" }, { status: 400 });
  }
  const resumeProfileId = await resolveResumeProfileId(
    (body as { resumeProfileId?: unknown }).resumeProfileId,
  );
  if (!resumeProfileId) {
    return NextResponse.json({ error: "resume profile not found" }, { status: 400 });
  }
  const maxOrder = await prisma.experience.aggregate({
    where: { resumeProfileId },
    _max: { orderIndex: true },
  });
  const exp = await prisma.experience.create({
    data: {
      resumeProfileId,
      company: body.company.trim(),
      title: body.title.trim(),
      location: body.location?.trim() || null,
      startDate: body.startDate.trim(),
      endDate: body.endDate?.trim() || null,
      bullets: JSON.stringify(validateBullets(body.bullets)),
      orderIndex: body.orderIndex ?? (maxOrder._max.orderIndex ?? -1) + 1,
    },
  });
  return NextResponse.json({ ok: true, experience: exp });
}
