"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const ACTIONS = [
  { value: "interested", label: "Interested", color: "bg-blue-600 hover:bg-blue-700 text-white" },
  { value: "applied", label: "Applied", color: "bg-emerald-600 hover:bg-emerald-700 text-white" },
  { value: "interview", label: "Interview", color: "bg-violet-600 hover:bg-violet-700 text-white" },
  { value: "declined", label: "Not interested", color: "bg-zinc-200 hover:bg-zinc-300 text-zinc-700" },
] as const;

export function StatusButtons({
  jobId,
  current,
}: {
  jobId: number;
  current: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState(current);

  async function setTo(next: string) {
    setBusy(next);
    try {
      const res = await fetch(`/api/jobs/${jobId}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (res.ok) {
        const data = (await res.json()) as { status: string };
        setStatus(data.status);
        router.refresh();
      } else {
        const err = await res.text();
        alert(`Failed: ${err}`);
      }
    } catch (e) {
      alert(`Network error: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {ACTIONS.map((a) => (
        <button
          key={a.value}
          disabled={busy !== null}
          onClick={() => setTo(a.value)}
          className={`px-3 py-1.5 rounded text-sm font-medium transition-colors disabled:opacity-50 ${
            status === a.value ? "ring-2 ring-offset-2 ring-blue-500" : ""
          } ${a.color}`}
        >
          {busy === a.value ? "…" : a.label}
        </button>
      ))}
    </div>
  );
}
