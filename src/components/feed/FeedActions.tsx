"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

// Tailor / Dismiss buttons for one feed posting.
export function FeedActions(props: {
  id: number;
  status: string;
  jobId: number | null;
  compact?: boolean;
  // Profile to tailor from; omitted = let Tailor auto-pick.
  resumeProfileId?: number | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<"tailor" | "dismiss" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const h = props.compact ? "min-h-[36px] px-3" : "min-h-[44px] px-4";

  async function tailor() {
    setBusy("tailor");
    setErr(null);
    const res = await fetch(`/api/feed/${props.id}/tailor`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resumeProfileId: props.resumeProfileId ?? null }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setBusy(null);
      setErr(data.error || "Couldn't start tailoring");
      return;
    }
    const qs = data.logName ? `?tailoring=${encodeURIComponent(data.logName)}` : "";
    router.push(`/threads/${data.jobId}${qs}`);
  }

  async function setStatus(status: "new" | "dismissed") {
    setBusy("dismiss");
    setErr(null);
    const res = await fetch(`/api/feed/${props.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    setBusy(null);
    if (!res.ok) setErr("Couldn't update");
    else router.refresh();
  }

  if (props.jobId) {
    return (
      <a
        href={`/threads/${props.jobId}`}
        className={`inline-flex items-center ${h} rounded-lg border border-zinc-300 bg-white text-sm font-medium text-zinc-700 hover:bg-zinc-50`}
      >
        Open thread
      </a>
    );
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <button
        onClick={tailor}
        disabled={busy !== null}
        className={`inline-flex items-center ${h} rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-hover disabled:opacity-60`}
      >
        {busy === "tailor" ? "Starting…" : "Tailor"}
      </button>
      {props.status === "dismissed" ? (
        <button
          onClick={() => setStatus("new")}
          disabled={busy !== null}
          className={`inline-flex items-center ${h} rounded-lg border border-zinc-300 bg-white text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60`}
        >
          Restore
        </button>
      ) : (
        <button
          onClick={() => setStatus("dismissed")}
          disabled={busy !== null}
          className={`inline-flex items-center ${h} rounded-lg border border-zinc-300 bg-white text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60`}
        >
          {busy === "dismiss" ? "…" : "Dismiss"}
        </button>
      )}
      {err && <span className="text-xs text-red-600">{err}</span>}
    </div>
  );
}
