// Extracts the company name and role title from a pasted job description with
// a quick LLM call (sonnet — this is light work). Used by /threads/new to
// pre-fill the confirm step before the user saves.

import { NextResponse } from "next/server";
import { callClaude, extractJson } from "@/lib/llm";

export const maxDuration = 60;

type Extracted = { company: string; role: string; location?: string };

export async function POST(req: Request) {
  const body = (await req.json()) as { jdText?: string };
  const jdText = (body.jdText || "").trim();
  if (jdText.length < 20) {
    return NextResponse.json({ error: "Paste a longer job description." }, { status: 400 });
  }

  const prompt = `Extract the hiring company name and the job title/role from this job description.

Rules:
- "company" = the employer doing the hiring. If a staffing agency posted it on behalf of a client and the client isn't named, use the agency. If you genuinely can't tell, use "".
- "role" = the job title as written (e.g. "Senior iOS Engineer"). Strip location/req-id noise.
- "location" = primary location if clearly stated, else "".
- Do NOT invent. Empty string when unsure.

Return ONLY one JSON object on a single line, no prose, no fences:
{"company": "...", "role": "...", "location": "..."}

=== JOB DESCRIPTION ===
${jdText.slice(0, 6000)}

=== RESPONSE (JSON only) ===`;

  try {
    const raw = await callClaude(prompt, { model: "sonnet", timeoutMs: 60_000 });
    const parsed = extractJson<Extracted>(raw);
    if (!parsed) {
      return NextResponse.json({ ok: true, company: "", role: "", location: "" });
    }
    return NextResponse.json({
      ok: true,
      company: (parsed.company || "").trim(),
      role: (parsed.role || "").trim(),
      location: (parsed.location || "").trim(),
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
