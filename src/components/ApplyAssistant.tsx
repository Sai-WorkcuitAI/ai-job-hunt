"use client";

import { useState } from "react";

type AnsweredQuestion = {
  question: string;
  answer: string;
  kind: "free_text" | "short" | "yes_no" | "numeric";
};

export function ApplyAssistant({ jobId }: { jobId: number }) {
  const [questionsText, setQuestionsText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<AnsweredQuestion[]>([]);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  async function generate() {
    setBusy(true);
    setError(null);
    setResults([]);
    try {
      const res = await fetch(`/api/jobs/${jobId}/answer-questions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionsText }),
      });
      const data = (await res.json()) as
        | { ok: true; questions: AnsweredQuestion[] }
        | { error: string; raw?: string };
      if ("ok" in data) {
        setResults(data.questions);
      } else {
        setError(data.error || "Unknown error");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function copy(text: string, idx: number) {
    await navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1500);
  }

  return (
    <section className="bg-white border border-zinc-200 rounded-lg p-5">
      <div className="flex items-baseline justify-between mb-3">
        <h2 className="font-semibold">Apply Assistant (fallback)</h2>
        <span className="text-xs text-zinc-500">
          Use this when "Auto-fill in Chrome" doesn't recognize the form
        </span>
      </div>
      <p className="text-sm text-zinc-600 mb-3">
        Paste the application form's questions below — separate them with blank
        lines or a numbered list. The model uses your full profile + this job's
        tailoring to draft answers grounded in real experience.
      </p>
      <textarea
        value={questionsText}
        onChange={(e) => setQuestionsText(e.target.value)}
        rows={6}
        placeholder={
          "1. Please describe your AI experience.\n2. Why do you want to work at <Company>?\n3. Have you shipped a feature that reached a large number of users?"
        }
        className="w-full px-3 py-2 rounded border border-zinc-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      <div className="flex items-center gap-3 mt-3">
        <button
          onClick={generate}
          disabled={busy || questionsText.trim().length < 5}
          className="px-4 py-1.5 rounded bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
        >
          {busy ? "Generating…" : "Generate answers"}
        </button>
        {busy && (
          <span className="text-xs text-zinc-500">
            Opus call, usually 30–60s
          </span>
        )}
      </div>
      {error && (
        <div className="mt-3 p-3 rounded bg-rose-50 border border-rose-200 text-sm text-rose-800">
          {error}
        </div>
      )}
      {results.length > 0 && (
        <div className="mt-5 space-y-4">
          {results.map((r, i) => (
            <div key={i} className="border border-zinc-200 rounded p-3 bg-zinc-50">
              <div className="flex items-start justify-between gap-3">
                <div className="text-sm font-medium text-zinc-900 flex-1">
                  Q{i + 1}.{" "}
                  <span className="font-normal text-zinc-700">{r.question}</span>
                </div>
                <span className="text-xs text-zinc-500 whitespace-nowrap">
                  {r.kind}
                </span>
              </div>
              <textarea
                readOnly
                value={r.answer}
                rows={r.kind === "yes_no" || r.kind === "numeric" || r.kind === "short" ? 2 : 5}
                className="block w-full mt-2 px-2 py-1.5 rounded border border-zinc-200 bg-white text-sm focus:outline-none"
                onFocus={(e) => e.currentTarget.select()}
              />
              <button
                onClick={() => copy(r.answer, i)}
                className="mt-2 text-xs text-blue-600 hover:underline"
              >
                {copiedIdx === i ? "Copied ✓" : "Copy answer"}
              </button>
            </div>
          ))}
          <div className="text-xs text-zinc-500">
            Review each answer before pasting. The model never invents skills,
            but wording is a draft — tighten anything that doesn't sound like
            you.
          </div>
        </div>
      )}
    </section>
  );
}
