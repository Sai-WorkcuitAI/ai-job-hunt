"use client";

// Summary cards + status filter chips for the Threads list.
// Cards are clickable shortcuts that set URL query params; the server page
// reads those params and filters. Counts are computed server-side (unfiltered)
// and passed in, so the cards always show totals regardless of the active view.

import { useRouter, useSearchParams } from "next/navigation";
import { THREAD_STATUSES, statusPillClasses } from "@/lib/thread-status";

export type ThreadCounts = {
  total: number;
  today: number;
  applied: number;
  interviewing: number;
  saved: number;
  byStatus: Record<string, number>;
};

type CardKey = "today" | "applied" | "interviewing" | "saved";

export function ThreadsSummary({ counts }: { counts: ThreadCounts }) {
  const router = useRouter();
  const params = useSearchParams();
  const status = params.get("status") || "";
  const applied = params.get("applied") === "1";
  const range = params.get("range") || "";

  // Build a URL that preserves the search term (q) but resets the filter keys,
  // then applies the given overrides.
  function go(overrides: Record<string, string | null>) {
    const next = new URLSearchParams();
    const q = params.get("q");
    if (q) next.set("q", q);
    for (const [k, v] of Object.entries(overrides)) {
      if (v) next.set(k, v);
    }
    const qs = next.toString();
    router.push(qs ? `/threads?${qs}` : "/threads");
  }

  const cards: {
    key: CardKey;
    label: string;
    value: number;
    active: boolean;
    onClick: () => void;
    accent: string;
  }[] = [
    {
      key: "today",
      label: "Applied today",
      value: counts.today,
      active: range === "today",
      onClick: () => go({ range: "today" }),
      accent: "text-accent",
    },
    {
      key: "applied",
      label: "Total applications",
      value: counts.applied,
      active: applied,
      onClick: () => go({ applied: "1" }),
      accent: "text-blue-700",
    },
    {
      key: "interviewing",
      label: "Interviewing",
      value: counts.interviewing,
      active: status === "Interviewing",
      onClick: () => go({ status: "Interviewing" }),
      accent: "text-amber-700",
    },
    {
      key: "saved",
      label: "Saved (to apply)",
      value: counts.saved,
      active: status === "Saved",
      onClick: () => go({ status: "Saved" }),
      accent: "text-zinc-700",
    },
  ];

  const noFilter = !status && !applied && !range;

  return (
    <div className="space-y-3">
      {/* Count cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        {cards.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={c.onClick}
            aria-pressed={c.active}
            className={`flex flex-col items-start min-h-[64px] rounded-xl border bg-white px-3 py-2.5 text-left transition-colors active:bg-zinc-50 ${
              c.active
                ? "border-accent ring-1 ring-accent"
                : "border-zinc-200 hover:border-zinc-300"
            }`}
          >
            <span className={`text-2xl font-semibold tabular-nums ${c.accent}`}>
              {c.value}
            </span>
            <span className="text-xs text-zinc-500 mt-0.5">{c.label}</span>
          </button>
        ))}
      </div>

      {/* Status filter chips */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => go({})}
          aria-pressed={noFilter}
          className={`min-h-[36px] px-3 rounded-full text-sm font-medium transition-colors ${
            noFilter
              ? "bg-accent text-white"
              : "bg-white border border-zinc-200 text-zinc-600 hover:border-zinc-300"
          }`}
        >
          All
          <span className="ml-1.5 text-xs opacity-70 tabular-nums">{counts.total}</span>
        </button>
        {[
          ...THREAD_STATUSES,
          ...Object.keys(counts.byStatus)
            .filter((s) => !(THREAD_STATUSES as readonly string[]).includes(s))
            .sort(),
        ].map((s) => {
          const active = status === s;
          return (
            <button
              key={s}
              type="button"
              onClick={() => go({ status: s })}
              aria-pressed={active}
              className={`min-h-[36px] px-3 rounded-full text-sm font-medium border transition-colors ${
                active
                  ? "border-accent ring-1 ring-accent " + statusPillClasses(s)
                  : "bg-white border-zinc-200 text-zinc-600 hover:border-zinc-300"
              }`}
            >
              {s}
              <span className="ml-1.5 text-xs opacity-70 tabular-nums">
                {counts.byStatus[s] ?? 0}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
