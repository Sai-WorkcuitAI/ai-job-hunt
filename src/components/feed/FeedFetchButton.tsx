"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

// Starts a feed run now instead of waiting for the hourly timer.
export function FeedFetchButton() {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    const res = await fetch("/api/feed/run", { method: "POST" });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    setMsg(
      !res.ok
        ? "Couldn't start"
        : data.alreadyRunning
          ? "A fetch is already running"
          : "Fetching… new jobs appear in a minute or two",
    );
    // Refresh a couple of times so new rows show up without a manual reload.
    if (res.ok) {
      setTimeout(() => router.refresh(), 60_000);
      setTimeout(() => router.refresh(), 150_000);
    }
  }

  return (
    <div className="flex items-center gap-2">
      {msg && <span className="hidden sm:inline text-xs text-zinc-500">{msg}</span>}
      <button
        onClick={run}
        disabled={busy}
        className="flex items-center min-h-[44px] px-4 rounded-lg border border-zinc-300 bg-white text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
      >
        Fetch now
      </button>
    </div>
  );
}
