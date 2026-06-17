"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { THREAD_STATUSES } from "@/lib/thread-status";

export function ThreadsControls() {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") || "");
  const status = params.get("status") || "";
  const firstRender = useRef(true);

  // Debounce search → URL.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const t = setTimeout(() => {
      const next = new URLSearchParams(Array.from(params.entries()));
      if (q.trim()) next.set("q", q.trim());
      else next.delete("q");
      router.push(`/threads?${next.toString()}`);
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  function setStatus(value: string) {
    const next = new URLSearchParams(Array.from(params.entries()));
    if (value) next.set("status", value);
    else next.delete("status");
    router.push(`/threads?${next.toString()}`);
  }

  return (
    <div className="flex flex-col sm:flex-row gap-2">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search company or role…"
        className="flex-1 min-h-[44px] px-3 rounded-lg border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-accent"
      />
      <select
        value={status}
        onChange={(e) => setStatus(e.target.value)}
        className="min-h-[44px] px-3 rounded-lg border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-accent"
      >
        <option value="">All statuses</option>
        {THREAD_STATUSES.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
    </div>
  );
}
