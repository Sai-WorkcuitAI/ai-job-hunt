"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CollapsibleCard } from "./CollapsibleCard";
import { useResumeProfileId } from "./ResumeProfileContext";

export type SkillRow = {
  id: number;
  category: string;
  items: string[];
  priority: number;
};

function SkillForm({
  initial,
  onSaved,
  onCancel,
}: {
  initial: SkillRow;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState({
    category: initial.category,
    items: initial.items.join(", "),
    priority: initial.priority,
  });
  const [busy, setBusy] = useState(false);
  const resumeProfileId = useResumeProfileId();

  async function save() {
    if (!form.category.trim()) {
      alert("Category required.");
      return;
    }
    setBusy(true);
    try {
      const isNew = initial.id === 0;
      const url = isNew ? "/api/skills" : `/api/skills/${initial.id}`;
      const method = isNew ? "POST" : "PUT";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeProfileId,
          category: form.category,
          items: form.items.split(",").map((s) => s.trim()).filter(Boolean),
          priority: form.priority,
        }),
      });
      if (res.ok) {
        onSaved();
      } else {
        alert(await res.text());
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="bg-zinc-50 border border-zinc-200 rounded p-3 space-y-2">
      <div className="grid grid-cols-3 gap-3">
        <label className="text-xs text-zinc-600 col-span-1">
          Category
          <input
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            placeholder="iOS / Backend & Cloud / AI/ML"
            className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </label>
        <label className="text-xs text-zinc-600 col-span-2">
          Items (comma-separated)
          <input
            value={form.items}
            onChange={(e) => setForm({ ...form, items: e.target.value })}
            placeholder="Swift, SwiftUI, UIKit, ..."
            className="block w-full mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </label>
      </div>
      <label className="text-xs text-zinc-600">
        Priority (higher = shows first)
        <input
          type="number"
          value={form.priority}
          onChange={(e) => setForm({ ...form, priority: Number(e.target.value) || 0 })}
          className="block w-24 mt-0.5 px-2 py-1 rounded border border-zinc-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-accent"
        />
      </label>
      <div className="flex gap-2">
        <button
          onClick={save}
          disabled={busy}
          className="px-3 py-1.5 rounded bg-accent text-white text-sm font-medium hover:bg-accent-hover disabled:opacity-50"
        >
          {busy ? "Saving…" : "Save"}
        </button>
        <button
          onClick={onCancel}
          disabled={busy}
          className="px-3 py-1.5 rounded bg-zinc-200 text-zinc-700 text-sm font-medium hover:bg-zinc-300"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

function SkillRowView({ skill, onChanged }: { skill: SkillRow; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  async function destroy() {
    if (!confirm(`Delete skill category: ${skill.category}?`)) return;
    setBusy(true);
    try {
      await fetch(`/api/skills/${skill.id}`, { method: "DELETE" });
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  if (editing) {
    return (
      <SkillForm
        initial={skill}
        onCancel={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          onChanged();
        }}
      />
    );
  }

  return (
    <div className="flex items-start gap-3">
      <div className="flex-1 text-sm">
        <span className="font-medium">{skill.category}:</span>{" "}
        <span className="text-zinc-700">{skill.items.join(", ")}</span>
        <span className="text-xs text-zinc-400 ml-2">priority {skill.priority}</span>
      </div>
      <div className="flex gap-2 text-xs">
        <button onClick={() => setEditing(true)} className="text-accent hover:underline">
          Edit
        </button>
        <button
          onClick={destroy}
          disabled={busy}
          className="text-rose-600 hover:underline"
        >
          Delete
        </button>
      </div>
    </div>
  );
}

export function SkillSection({ items }: { items: SkillRow[] }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const onChanged = () => router.refresh();

  return (
    <CollapsibleCard
      title="Skills"
      action={
        !adding ? (
          <button
            onClick={() => setAdding(true)}
            className="text-xs text-accent hover:underline min-h-[44px] flex items-center"
          >
            + Add category
          </button>
        ) : undefined
      }
    >
      <div className="space-y-2">
        {items.map((s) => (
          <SkillRowView key={s.id} skill={s} onChanged={onChanged} />
        ))}
        {adding && (
          <SkillForm
            initial={{ id: 0, category: "", items: [], priority: 50 }}
            onCancel={() => setAdding(false)}
            onSaved={() => {
              setAdding(false);
              onChanged();
            }}
          />
        )}
      </div>
    </CollapsibleCard>
  );
}
