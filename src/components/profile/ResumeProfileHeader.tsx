"use client";

// The selected resume profile's own fields: name, what roles it targets, and
// its base summary. Also "Set as default" and "Delete profile".

import { useRouter } from "next/navigation";
import { useState } from "react";

export type ResumeProfileDetail = {
  id: number;
  name: string;
  description: string | null;
  summary: string;
  isDefault: boolean;
};

const inputCls =
  "block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-accent";

export function ResumeProfileHeader({
  profile,
  canDelete,
}: {
  profile: ResumeProfileDetail;
  canDelete: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: profile.name,
    description: profile.description || "",
    summary: profile.summary,
  });

  async function patch(body: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await fetch(`/api/resume-profiles/${profile.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        alert(j.error || "Save failed.");
        return false;
      }
      router.refresh();
      return true;
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (await patch({ name: form.name, description: form.description || null, summary: form.summary })) {
      setEditing(false);
    }
  }

  async function destroy() {
    if (
      !confirm(
        `Delete the "${profile.name}" profile and all of its experience, projects, skills and education? This can't be undone.`,
      )
    )
      return;
    setBusy(true);
    try {
      const res = await fetch(`/api/resume-profiles/${profile.id}`, { method: "DELETE" });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        alert(j.error || "Delete failed.");
        return;
      }
      router.push("/profile");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  if (editing) {
    return (
      <section className="bg-white border border-zinc-200 rounded-lg p-4 sm:p-6 space-y-3">
        <label className="block text-xs text-zinc-600">
          Profile name
          <input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className={inputCls}
          />
        </label>
        <label className="block text-xs text-zinc-600">
          What roles is this profile for?
          <input
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className={inputCls}
          />
        </label>
        <label className="block text-xs text-zinc-600">
          Base summary (the AI rewrites it per job)
          <textarea
            value={form.summary}
            onChange={(e) => setForm({ ...form, summary: e.target.value })}
            rows={5}
            className={inputCls}
          />
        </label>
        <div className="flex gap-2 pt-1">
          <button
            onClick={save}
            disabled={busy}
            className="px-3 py-1.5 rounded bg-accent text-white text-sm font-medium hover:bg-accent-hover disabled:opacity-50"
          >
            {busy ? "Saving…" : "Save"}
          </button>
          <button
            onClick={() => setEditing(false)}
            disabled={busy}
            className="px-3 py-1.5 rounded bg-zinc-200 text-zinc-700 text-sm font-medium hover:bg-zinc-300"
          >
            Cancel
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-white border border-zinc-200 rounded-lg p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-2">
        <div>
          <h2 className="font-semibold">
            {profile.name}
            {profile.isDefault && (
              <span className="ml-2 align-middle text-[10px] uppercase tracking-wide text-zinc-500 bg-zinc-100 rounded px-1.5 py-0.5">
                default
              </span>
            )}
          </h2>
          {profile.description && (
            <p className="text-xs text-zinc-500 mt-0.5">{profile.description}</p>
          )}
        </div>
        <div className="flex gap-3 text-xs">
          <button onClick={() => setEditing(true)} className="text-accent hover:underline">
            Edit
          </button>
          {!profile.isDefault && (
            <button
              onClick={() => patch({ isDefault: true })}
              disabled={busy}
              className="text-zinc-600 hover:underline"
            >
              Set as default
            </button>
          )}
          {canDelete && (
            <button onClick={destroy} disabled={busy} className="text-rose-600 hover:underline">
              Delete profile
            </button>
          )}
        </div>
      </div>
      <p className="text-sm text-zinc-700 leading-relaxed whitespace-pre-wrap">
        {profile.summary || <span className="text-zinc-400">No summary yet. Click Edit to add one.</span>}
      </p>
    </section>
  );
}
