"use client";

import { useEffect, useState } from "react";

type Prompt = {
  key: string;
  label: string;
  description: string;
  default: string;
  placeholders: string[];
  value: string | null; // null ⇒ using the code default
  customized: boolean;
};

export default function SettingsPage() {
  const [prompts, setPrompts] = useState<Prompt[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) => {
        if (alive) setPrompts(d.prompts as Prompt[]);
      })
      .catch((e) => alive && setError(String(e)));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-6">
      <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Settings</h1>
      <p className="mt-1 text-sm text-zinc-500">
        Edit the prompts that power resume tailoring and thread chat. Changes take
        effect on the next run. Leave a prompt untouched to use the built-in
        default.
      </p>

      {error && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      {prompts === null && !error && (
        <div className="mt-6 text-sm text-zinc-500">Loading…</div>
      )}

      <div className="mt-6 space-y-8">
        {prompts?.map((p) => (
          <PromptEditor key={p.key} prompt={p} />
        ))}
      </div>
    </div>
  );
}

function PromptEditor({ prompt }: { prompt: Prompt }) {
  const [text, setText] = useState(prompt.value ?? prompt.default);
  const [customized, setCustomized] = useState(prompt.customized);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const [message, setMessage] = useState<string | null>(null);

  const dirty = text !== (customized ? prompt.value ?? prompt.default : prompt.default);
  const matchesDefault = text.trim() === prompt.default.trim();

  async function save() {
    setStatus("saving");
    setMessage(null);
    // Saving text identical to the default just resets to default (keeps the DB clean).
    const value = matchesDefault ? "" : text;
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: prompt.key, value }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "save failed");
      setCustomized(Boolean(d.customized));
      setStatus("saved");
      setMessage(d.customized ? "Saved custom prompt." : "Reset to default.");
    } catch (e) {
      setStatus("error");
      setMessage(e instanceof Error ? e.message : String(e));
    }
  }

  async function reset() {
    setStatus("saving");
    setMessage(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: prompt.key, value: "" }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "reset failed");
      setText(prompt.default);
      setCustomized(false);
      setStatus("saved");
      setMessage("Reset to default.");
    } catch (e) {
      setStatus("error");
      setMessage(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-zinc-900">{prompt.label}</h2>
          <p className="mt-1 text-sm text-zinc-500">{prompt.description}</p>
        </div>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
            customized
              ? "bg-accent-soft text-accent"
              : "bg-zinc-100 text-zinc-500"
          }`}
        >
          {customized ? "Customized" : "Default"}
        </span>
      </div>

      {prompt.placeholders.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-zinc-500">
            Keep these placeholders to keep their values:
          </span>
          {prompt.placeholders.map((ph) => (
            <code
              key={ph}
              className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-700"
            >
              {ph}
            </code>
          ))}
        </div>
      )}

      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setStatus("idle");
          setMessage(null);
        }}
        spellCheck={false}
        className="mt-3 h-80 w-full resize-y rounded-lg border border-zinc-300 bg-white p-3 font-mono text-xs leading-relaxed text-zinc-800 focus:outline-none focus:ring-2 focus:ring-accent"
      />

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          onClick={save}
          disabled={status === "saving" || !dirty}
          className="inline-flex min-h-[40px] items-center rounded-lg bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
        >
          {status === "saving" ? "Saving…" : "Save"}
        </button>
        <button
          onClick={reset}
          disabled={status === "saving" || (!customized && matchesDefault)}
          className="inline-flex min-h-[40px] items-center rounded-lg border border-zinc-300 bg-white px-4 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Reset to default
        </button>
        {message && (
          <span
            className={`text-sm ${
              status === "error" ? "text-red-600" : "text-zinc-500"
            }`}
          >
            {message}
          </span>
        )}
        {status === "idle" && dirty && !message && (
          <span className="text-sm text-amber-600">Unsaved changes</span>
        )}
      </div>
    </section>
  );
}
