"use client";

import { useState } from "react";

export function AutofillButton({
  jobId,
  hasPdf,
}: {
  jobId: number;
  hasPdf: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function launch() {
    if (
      !confirm(
        "This will open a Chrome window and auto-fill the application form. You must still review every field — especially work-auth, salary, location, and yes/no questions — before clicking Submit yourself. Continue?",
      )
    )
      return;
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch(`/api/jobs/${jobId}/autofill`, { method: "POST" });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (res.ok && data.ok) {
        setMsg(data.message || "Launched.");
      } else {
        setErr(data.error || `HTTP ${res.status}`);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        onClick={launch}
        disabled={busy || !hasPdf}
        title={hasPdf ? "" : "Run jobs:tailor for this job first — needs the tailored PDF to upload."}
        className="px-4 py-2 rounded bg-violet-600 text-white text-sm font-medium hover:bg-violet-700 disabled:opacity-50"
      >
        {busy ? "Launching…" : "Auto-fill in Chrome"}
      </button>
      {msg && (
        <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-2 py-1 max-w-xs">
          {msg}
        </div>
      )}
      {err && (
        <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded px-2 py-1 max-w-xs">
          {err}
        </div>
      )}
    </div>
  );
}
