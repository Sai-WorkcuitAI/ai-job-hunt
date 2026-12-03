import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { resolveResumeProfileId } from "@/lib/profile";

export async function POST(req: Request) {
  const body = (await req.json()) as {
    institution: string;
    location?: string | null;
    degree: string;
    startDate: string;
    endDate?: string | null;
    coursework?: string[];
    orderIndex?: number;
  };
  if (!body.institution?.trim() || !body.degree?.trim() || !body.startDate?.trim()) {
    return NextResponse.json({ error: "institution, degree, startDate required" }, { status: 400 });
  }
  const resumeProfileId = await resolveResumeProfileId(
    (body as { resumeProfileId?: unknown }).resumeProfileId,
  );
  if (!resumeProfileId) {
    return NextResponse.json({ error: "resume profile not found" }, { status: 400 });
  }
  const maxOrder = await prisma.education.aggregate({
    where: { resumeProfileId },
    _max: { orderIndex: true },
  });
  const edu = await prisma.education.create({
    data: {
      resumeProfileId,
      institution: body.institution.trim(),
      location: body.location?.trim() || null,
      degree: body.degree.trim(),
      startDate: body.startDate.trim(),
      endDate: body.endDate?.trim() || null,
      coursework: Array.isArray(body.coursework) && body.coursework.length > 0
        ? JSON.stringify(body.coursework.map(String).filter(Boolean))
        : null,
      orderIndex: body.orderIndex ?? (maxOrder._max.orderIndex ?? -1) + 1,
    },
  });
  return NextResponse.json({ ok: true, education: edu });
}
