// Settings API for the editable LLM prompt instructions.
//   GET  → both prompts with their code default + current override (if any)
//   PUT  → { key, value } upserts an override; an empty value resets to default
//          (deletes the row).
//
// The prompt builders (buildTailoringPrompt / buildChatPrompt) read these
// overrides at call time, so a save takes effect on the next tailoring/chat run.

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { SETTING_KEYS } from "@/lib/settings";
import { DEFAULT_TAILORING_INSTRUCTIONS } from "@/lib/tailoring/prompt";
import { DEFAULT_CHAT_INSTRUCTIONS } from "@/lib/answer-questions";

type PromptMeta = {
  key: string;
  label: string;
  description: string;
  default: string;
  placeholders: string[];
};

const PROMPTS: PromptMeta[] = [
  {
    key: SETTING_KEYS.resumePrompt,
    label: "Resume tailoring prompt",
    description:
      "Instructions used to turn a job description + your profile into the tailored resume edit set. Your profile and the job posting are appended automatically below these instructions.",
    default: DEFAULT_TAILORING_INSTRUCTIONS,
    placeholders: [
      "{{EXPERIENCE_GUIDANCE}}",
      "{{PROJECT_MAX_INDEX}}",
      "{{SKILL_MAX_INDEX}}",
      "{{JDSUMMARY_MAX_WORDS}}",
      "{{RATIONALE_MAX_WORDS}}",
    ],
  },
  {
    key: SETTING_KEYS.chatPrompt,
    label: "Chat prompt",
    description:
      "System instructions for the per-thread chat assistant. Your profile, the tailored resume framing, the job description, and the conversation are appended automatically below these instructions.",
    default: DEFAULT_CHAT_INSTRUCTIONS,
    placeholders: [],
  },
];

const VALID_KEYS = new Set(PROMPTS.map((p) => p.key));

export async function GET() {
  const rows = await prisma.setting.findMany({
    where: { key: { in: PROMPTS.map((p) => p.key) } },
  });
  const overrides = new Map(rows.map((r) => [r.key, r.value]));

  const prompts = PROMPTS.map((p) => {
    const override = overrides.get(p.key) ?? null;
    return {
      key: p.key,
      label: p.label,
      description: p.description,
      default: p.default,
      placeholders: p.placeholders,
      value: override, // null ⇒ using default
      customized: override !== null,
    };
  });

  return NextResponse.json({ prompts });
}

export async function PUT(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    key?: string;
    value?: string;
  } | null;

  const key = body?.key;
  if (!key || !VALID_KEYS.has(key)) {
    return NextResponse.json({ error: "unknown setting key" }, { status: 400 });
  }

  const value = (body?.value ?? "").trim();

  // Empty value ⇒ revert to the code default by removing the override row.
  if (value.length === 0) {
    await prisma.setting.deleteMany({ where: { key } });
    return NextResponse.json({ ok: true, key, customized: false, value: null });
  }

  await prisma.setting.upsert({
    where: { key },
    create: { key, value },
    update: { value },
  });
  return NextResponse.json({ ok: true, key, customized: true, value });
}
