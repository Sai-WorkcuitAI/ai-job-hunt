// Thread chat. POST appends a user message, calls the LLM with the JD +
// tailored resume + prior conversation as context (buildChatPrompt), persists
// both the user and assistant turns, and returns the assistant reply.

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { loadProfile } from "@/lib/profile";
import { callClaude } from "@/lib/llm";
import { buildChatPrompt, type ChatTurn } from "@/lib/answer-questions";
import { SETTING_KEYS, getSettingValue } from "@/lib/settings";

export const maxDuration = 240; // Opus calls can run long

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const jobId = Number(id);
  if (!Number.isInteger(jobId)) return NextResponse.json({ error: "bad id" }, { status: 400 });

  const body = (await req.json()) as { content?: string };
  const content = (body.content || "").trim();
  if (content.length === 0) {
    return NextResponse.json({ error: "empty message" }, { status: 400 });
  }

  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { company: true, tailoring: true },
  });
  if (!job) return NextResponse.json({ error: "thread not found" }, { status: 404 });

  // Prior conversation (oldest first), captured before we insert the new turn.
  const prior = await prisma.message.findMany({
    where: { threadId: jobId },
    orderBy: { createdAt: "asc" },
  });
  const history: ChatTurn[] = prior.map((m) => ({
    role: m.role === "assistant" ? "assistant" : "user",
    content: m.content,
  }));

  // Persist the user turn immediately so it isn't lost if the model call fails.
  const userMsg = await prisma.message.create({
    data: { threadId: jobId, role: "user", content },
  });

  // Answer from the profile the resume was built from (else the thread's pick).
  const profile = await loadProfile(job.tailoring?.resumeProfileId ?? job.resumeProfileId);
  const chatInstructions =
    (await getSettingValue(prisma, SETTING_KEYS.chatPrompt)) ?? undefined;
  const prompt = buildChatPrompt({
    profile,
    job: { title: job.title, company: job.company.name, jdText: job.jdText },
    tailoring: job.tailoring
      ? {
          jdSummary: job.tailoring.jdSummary,
          summaryRewritten: job.tailoring.summaryRewritten,
          rationaleMd: job.tailoring.rationaleMd,
        }
      : null,
    history,
    message: content,
    instructions: chatInstructions,
  });

  try {
    const raw = await callClaude(prompt, { model: "opus", timeoutMs: 180_000 });
    const reply = raw.trim();
    if (!reply) {
      return NextResponse.json({ error: "empty model response", userMessage: userMsg }, { status: 502 });
    }
    const assistantMsg = await prisma.message.create({
      data: { threadId: jobId, role: "assistant", content: reply },
    });
    return NextResponse.json({ ok: true, userMessage: userMsg, assistantMessage: assistantMsg });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e), userMessage: userMsg },
      { status: 500 },
    );
  }
}
