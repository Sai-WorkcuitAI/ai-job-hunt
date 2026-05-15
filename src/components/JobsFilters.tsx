"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

type Props = {
  companies: { id: number; name: string }[];
};

export function JobsFilters({ companies }: Props) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  function update(key: string, value: string | null) {
    const next = new URLSearchParams(params);
    if (value === null || value === "") next.delete(key);
    else next.set(key, value);
    startTransition(() => router.push(`/?${next.toString()}`, { scroll: false }));
  }

  const scoreMin = params.get("scoreMin") || "";
  const sponsor = params.get("sponsor") || "";
  const archetype = params.get("archetype") || "";
  const company = params.get("company") || "";
  const status = params.get("status") || "active";
  const search = params.get("search") || "";

  return (
    <div className="border-b border-zinc-200 bg-white">
      <div className="mx-auto max-w-7xl px-6 py-3 flex flex-wrap items-center gap-3 text-sm">
        <input
          type="text"
          placeholder="Search title or company"
          defaultValue={search}
          onChange={(e) => update("search", e.target.value || null)}
          className="px-3 py-1.5 rounded border border-zinc-300 w-64 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <select
          value={scoreMin}
          onChange={(e) => update("scoreMin", e.target.value)}
          className="px-3 py-1.5 rounded border border-zinc-300 bg-white"
        >
          <option value="">Any score</option>
          <option value="2">≥ 2.0</option>
          <option value="2.5">≥ 2.5</option>
          <option value="3">≥ 3.0</option>
          <option value="3.5">≥ 3.5</option>
          <option value="4">≥ 4.0</option>
        </select>
        <select
          value={sponsor}
          onChange={(e) => update("sponsor", e.target.value)}
          className="px-3 py-1.5 rounded border border-zinc-300 bg-white"
        >
          <option value="">Any sponsor</option>
          <option value="yes">Sponsors H1B</option>
          <option value="yes,unknown">Yes + unknown</option>
          <option value="no">No sponsor only</option>
        </select>
        <select
          value={archetype}
          onChange={(e) => update("archetype", e.target.value)}
          className="px-3 py-1.5 rounded border border-zinc-300 bg-white"
        >
          <option value="">Any role type</option>
          <option value="ios">iOS</option>
          <option value="backend">Backend</option>
          <option value="fullstack">Fullstack</option>
          <option value="ai">AI</option>
          <option value="other">Other</option>
        </select>
        <select
          value={company}
          onChange={(e) => update("company", e.target.value)}
          className="px-3 py-1.5 rounded border border-zinc-300 bg-white max-w-44"
        >
          <option value="">Any company</option>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => update("status", e.target.value)}
          className="px-3 py-1.5 rounded border border-zinc-300 bg-white"
        >
          <option value="active">Active (hide declined/applied)</option>
          <option value="all">All</option>
          <option value="new">New (unscored)</option>
          <option value="scored">Scored</option>
          <option value="tailored">Tailored</option>
          <option value="applied">Applied</option>
          <option value="interview">Interview</option>
          <option value="declined">Declined</option>
        </select>
        {pending && <span className="text-zinc-500 text-xs">filtering…</span>}
      </div>
    </div>
  );
}
