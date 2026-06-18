// Extracts the company name and role title from a pasted job description with
// a quick LLM call (sonnet — this is light work). Used by /threads/new to
// pre-fill the confirm step before the user saves.

import { NextResponse } from "next/server";
import { callClaude, extractJson } from "@/lib/llm";
import { fetchJobDescription } from "@/lib/fetch-jd";

export const maxDuration = 90;

type Extracted = { company: string; role: string; location?: string };

export async function POST(req: Request) {
  const body = (await req.json()) as { jdText?: string; url?: string };
  let jdText = (body.jdText || "").trim();
  const url = (body.url || "").trim();

  // If the user gave a link instead of pasting, fetch the page server-side and
  // use its text as the JD. Fetch failures (JS-walled / blocked sites) return
  // 422 so the UI can prompt for a manual paste.
  let fetched = false;
  if (jdText.length < 20 && url) {
    const r = await fetchJobDescription(url);
    if (!r.ok) {
      return NextResponse.json({ error: r.error }, { status: 422 });
    }
    jdText = r.text;
    fetched = true;
  }

  if (jdText.length < 20) {
    return NextResponse.json(
      { error: "Paste a job posting link or the job description." },
      { status: 400 },
    );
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
    // When we fetched from a URL, echo the extracted JD text back so the form
    // can populate the textarea for the user to review/edit.
    const jd = fetched ? { jdText } : {};
    if (!parsed) {
      return NextResponse.json({ ok: true, company: "", role: "", location: "", ...jd });
    }
    return NextResponse.json({
      ok: true,
      company: (parsed.company || "").trim(),
      role: (parsed.role || "").trim(),
      location: (parsed.location || "").trim(),
      ...jd,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
