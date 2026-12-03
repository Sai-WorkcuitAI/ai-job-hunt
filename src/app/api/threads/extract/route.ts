// Extracts job details and skill requirements in one call. The profile
// recommendation is scored locally before the user confirms.

import { NextResponse } from "next/server";
import { callClaude, extractJson } from "@/lib/llm";
import { fetchJobDescription } from "@/lib/fetch-jd";
import { recommendResumeProfile } from "@/lib/profile";
import { parseJobSkillRequirements } from "@/lib/profile-match";

export const maxDuration = 90;

type Extracted = {
  company?: unknown;
  role?: unknown;
  location?: unknown;
  skills?: unknown;
};

function textField(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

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

  const prompt = `Extract the hiring company, role, location, and technical skill requirements from this job description.

Rules:
- "company" = the employer doing the hiring. If a staffing agency posted it on behalf of a client and the client isn't named, use the agency. If you genuinely can't tell, use "".
- "role" = the job title as written (e.g. "Senior iOS Engineer"). Strip location/req-id noise.
- "location" = primary location if clearly stated, else "".
- "skills.required" = technologies or technical practices explicitly required. "skills.preferred" = technical terms described as preferred, optional, or used in the job with no explicit requirement.
- Copy short skill terms as written in the posting. Keep alternatives such as "Python or Java" in preferred. Ignore general soft skills and do not add implied tools or synonyms.
- Do NOT invent. Empty string when unsure.

Return ONLY one JSON object on a single line, no prose, no fences:
{"company": "...", "role": "...", "location": "...", "skills": {"required": [], "preferred": []}}

=== JOB DESCRIPTION ===
${jdText.slice(0, 6000)}

=== RESPONSE (JSON only) ===`;

  let parsed: Extracted | null = null;
  try {
    const raw = await callClaude(prompt, { model: "sonnet", timeoutMs: 60_000 });
    parsed = extractJson<Extracted>(raw);
  } catch (error) {
    console.error("Job detail extraction failed", error);
  }

  const role = textField(parsed?.role);
  const requirements = parseJobSkillRequirements(parsed?.skills);
  const profileMatch = await recommendResumeProfile({ title: role, jdText, requirements });
  return NextResponse.json({
    ok: true,
    company: textField(parsed?.company),
    role,
    location: textField(parsed?.location),
    requirements,
    profileMatch,
    ...(fetched ? { jdText } : {}),
  });
}
