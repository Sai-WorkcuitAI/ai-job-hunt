import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { loadProfile } from "@/lib/profile";
import { callClaude, extractJson } from "@/lib/llm";
import { buildAnswerPrompt, type AnswerOutput } from "@/lib/answer-questions";

export const maxDuration = 240; // Opus calls can run long

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const jobId = Number(id);
  if (!Number.isInteger(jobId)) return NextResponse.json({ error: "bad id" }, { status: 400 });

  const body = (await req.json()) as { questionsText?: string };
  const questionsText = (body.questionsText || "").trim();
  if (questionsText.length < 5) {
    return NextResponse.json({ error: "questionsText is empty" }, { status: 400 });
  }

  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { company: true, tailoring: true },
  });
  if (!job) return NextResponse.json({ error: "job not found" }, { status: 404 });

  const profile = await loadProfile(job.tailoring?.resumeProfileId ?? job.resumeProfileId);
  const prompt = buildAnswerPrompt({
    profile,
    job: { title: job.title, company: job.company.name, jdText: job.jdText },
    tailoring: job.tailoring
      ? {
          jdSummary: job.tailoring.jdSummary,
          summaryRewritten: job.tailoring.summaryRewritten,
          rationaleMd: job.tailoring.rationaleMd,
        }
      : null,
    questionsText,
  });

  try {
    const raw = await callClaude(prompt, { model: "opus", timeoutMs: 180_000 });
    const parsed = extractJson<AnswerOutput>(raw);
    if (!parsed || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      return NextResponse.json(
        {
          error: "could not parse model response",
          raw: raw.slice(0, 1000),
        },
        { status: 502 },
      );
    }
    return NextResponse.json({ ok: true, ...parsed });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
