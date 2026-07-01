// Key-value app settings, persisted in the Setting table. Currently holds the
// user-editable prompt-instruction overrides for the two LLM pipelines:
//   - resume tailoring (buildTailoringPrompt)
//   - thread chat        (buildChatPrompt)
//
// A missing row means "use the code default". The default instruction strings
// live next to the prompt builders (DEFAULT_TAILORING_INSTRUCTIONS in
// tailoring/prompt.ts, DEFAULT_CHAT_INSTRUCTIONS in answer-questions.ts).
//
// This module is framework-agnostic on purpose — no `@/` imports — so it can be
// used both from the Next.js server (messages route, settings API) and from the
// detached `tsx` tailoring process (run.ts) without path-alias resolution.

export const SETTING_KEYS = {
  resumePrompt: "prompt.resume.instructions",
  chatPrompt: "prompt.chat.instructions",
} as const;

export type SettingKey = (typeof SETTING_KEYS)[keyof typeof SETTING_KEYS];

// Narrow structural type so any concrete PrismaClient satisfies it, in either
// runtime, without importing the generated client here.
type PrismaSettingLike = {
  setting: {
    findUnique: (args: {
      where: { key: string };
    }) => Promise<{ value: string } | null>;
  };
};

// Returns the stored override for `key`, or null if none is set (→ use default).
export async function getSettingValue(
  prisma: PrismaSettingLike,
  key: string,
): Promise<string | null> {
  const row = await prisma.setting.findUnique({ where: { key } });
  const value = row?.value?.trim();
  return value ? value : null;
}
