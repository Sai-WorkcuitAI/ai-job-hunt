// List and create resume profiles.
//   GET  → [{ id, name, description, isDefault }]
//   POST { name, description?, summary?, copyFromId? } → new profile.
//        copyFromId duplicates that profile's summary + all its content.

import { NextResponse } from "next/server";
import { listResumeProfiles } from "@/lib/profile";
import { createResumeProfile } from "@/lib/resume-profiles";

export async function GET() {
  return NextResponse.json({ ok: true, profiles: await listResumeProfiles() });
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    name?: string;
    description?: string | null;
    summary?: string;
    copyFromId?: number | null;
  };
  const name = (body.name || "").trim();
  if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });
  const copyFromId =
    body.copyFromId === null || body.copyFromId === undefined ? null : Number(body.copyFromId);
  if (copyFromId !== null && !Number.isInteger(copyFromId)) {
    return NextResponse.json({ error: "bad copyFromId" }, { status: 400 });
  }
  try {
    const profile = await createResumeProfile({
      name,
      description: body.description?.trim() || null,
      summary: typeof body.summary === "string" ? body.summary : undefined,
      copyFromId,
    });
    return NextResponse.json({ ok: true, profile });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 400 },
    );
  }
}
