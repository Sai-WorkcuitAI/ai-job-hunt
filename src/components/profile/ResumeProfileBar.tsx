"use client";

// Tabs across the top of /profile: one per resume profile (Full Stack,
// Applied AI, ...), plus "+ New profile". Selecting a tab sets ?p=<id>.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export type ResumeProfileTab = {
  id: number;
  name: string;
  isDefault: boolean;
};

const inputCls =
  "block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-accent";

export function ResumeProfileBar({
  profiles,
  activeId,
}: {
  profiles: ResumeProfileTab[];
  activeId: number;
}) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [copyFrom, setCopyFrom] = useState<string>(String(activeId));

  async function create() {
    if (!name.trim()) {
      alert("Give the profile a name, e.g. \"Applied AI Engineer\".");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/resume-profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description: description || null,
          copyFromId: copyFrom ? Number(copyFrom) : null,
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(j.error || "Couldn't create the profile.");
        return;
      }
      setAdding(false);
      setName("");
      setDescription("");
      router.push(`/profile?p=${j.profile.id}`);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {profiles.map((p) => {
          const active = p.id === activeId;
          return (
            <Link
              key={p.id}
              href={`/profile?p=${p.id}`}
              className={`px-3 py-1.5 rounded-full text-sm border min-h-[36px] flex items-center gap-1.5 ${
                active
                  ? "bg-accent text-white border-accent"
                  : "bg-white text-zinc-700 border-zinc-300 hover:border-zinc-400"
              }`}
            >
              {p.name}
              {p.isDefault && (
                <span
                  className={`text-[10px] uppercase tracking-wide ${active ? "text-white/80" : "text-zinc-400"}`}
                >
                  default
                </span>
              )}
            </Link>
          );
        })}
        {!adding && (
          <button
            onClick={() => {
              setCopyFrom(String(activeId));
              setAdding(true);
            }}
            className="px-3 py-1.5 rounded-full text-sm border border-dashed border-zinc-300 text-accent hover:border-accent min-h-[36px]"
          >
            + New profile
          </button>
        )}
      </div>

      {adding && (
        <div className="bg-zinc-50 border border-zinc-200 rounded p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs text-zinc-600">
              Name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Applied AI Engineer"
                className={inputCls}
              />
            </label>
            <label className="text-xs text-zinc-600">
              Start from
              <select
                value={copyFrom}
                onChange={(e) => setCopyFrom(e.target.value)}
                className={inputCls}
              >
                <option value="">Blank profile</option>
                {profiles.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    Copy of {p.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block text-xs text-zinc-600">
            What roles is this profile for? (helps pick the right profile for a job later)
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="LLM apps, RAG, agents, evals, AI product integration"
              className={inputCls}
            />
          </label>
          <div className="flex gap-2">
            <button
              onClick={create}
              disabled={busy}
              className="px-3 py-1.5 rounded bg-accent text-white text-sm font-medium hover:bg-accent-hover disabled:opacity-50"
            >
              {busy ? "Creating…" : "Create profile"}
            </button>
            <button
              onClick={() => setAdding(false)}
              disabled={busy}
              className="px-3 py-1.5 rounded bg-zinc-200 text-zinc-700 text-sm font-medium hover:bg-zinc-300"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
