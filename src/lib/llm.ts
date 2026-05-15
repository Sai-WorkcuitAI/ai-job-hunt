// Thin wrapper around the `claude` CLI in headless (`-p`) mode.
// Lets us run LLM calls billed against the user's Claude Code subscription
// (Max plan) without requiring a separate ANTHROPIC_API_KEY.
//
// Why subprocess and not the SDK: the OAuth tokens that Claude Code uses to
// authenticate against the consumer Claude.ai service are not exposed to
// third-party Node apps. The CLI is the supported boundary.

import { spawn } from "node:child_process";

export type Model = "sonnet" | "opus" | "haiku";

export type LlmCallOptions = {
  model?: Model;
  timeoutMs?: number;
};

export class LlmError extends Error {
  constructor(
    message: string,
    public readonly code: number | null,
    public readonly stderr: string,
  ) {
    super(message);
  }
}

// Spawn `claude -p`, write the prompt to stdin, return stdout.
// Throws LlmError on non-zero exit or timeout.
export async function callClaude(
  prompt: string,
  opts: LlmCallOptions = {},
): Promise<string> {
  const model = opts.model || "sonnet";
  const timeoutMs = opts.timeoutMs || 120_000;

  return new Promise((resolve, reject) => {
    const proc = spawn("claude", ["-p", "--model", model], {
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      proc.kill("SIGKILL");
      reject(new LlmError(`claude -p timed out after ${timeoutMs}ms`, null, stderr));
    }, timeoutMs);

    proc.stdout.on("data", (d) => (stdout += d.toString()));
    proc.stderr.on("data", (d) => (stderr += d.toString()));

    proc.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new LlmError(`spawn failed: ${err.message}`, null, stderr));
    });

    proc.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) {
        resolve(stdout);
      } else {
        reject(new LlmError(`claude -p exited with code ${code}`, code, stderr));
      }
    });

    proc.stdin.write(prompt);
    proc.stdin.end();
  });
}

// Extract a JSON object from a model response. Tolerates:
//   - clean JSON (preferred)
//   - JSON wrapped in ```json fences
//   - JSON with leading/trailing prose
// Returns null on hard failure.
export function extractJson<T = unknown>(raw: string): T | null {
  if (!raw) return null;
  const trimmed = raw.trim();

  // First try: parse the whole thing.
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    // fall through
  }

  // Second try: strip markdown fences.
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
  if (fenced) {
    try {
      return JSON.parse(fenced[1]) as T;
    } catch {
      // fall through
    }
  }

  // Third try: find the outermost {...} or [...] block.
  const firstBrace = Math.min(
    ...["{", "["].map((c) => {
      const i = trimmed.indexOf(c);
      return i === -1 ? Number.POSITIVE_INFINITY : i;
    }),
  );
  if (firstBrace === Number.POSITIVE_INFINITY) return null;
  const open = trimmed[firstBrace];
  const close = open === "{" ? "}" : "]";
  const lastClose = trimmed.lastIndexOf(close);
  if (lastClose <= firstBrace) return null;
  const slice = trimmed.slice(firstBrace, lastClose + 1);
  try {
    return JSON.parse(slice) as T;
  } catch {
    return null;
  }
}

// Concurrency pool: run `tasks` with at most `concurrency` in flight.
// Each task receives its index for progress reporting.
export async function pool<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<(R | Error)[]> {
  const results: (R | Error)[] = new Array(items.length);
  let cursor = 0;
  async function spin() {
    while (cursor < items.length) {
      const i = cursor++;
      try {
        results[i] = await worker(items[i], i);
      } catch (e) {
        results[i] = e instanceof Error ? e : new Error(String(e));
      }
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () =>
    spin(),
  );
  await Promise.all(workers);
  return results;
}
